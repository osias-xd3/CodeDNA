"""Comparison and recommendation shaping helpers for API responses."""
from collections import defaultdict
from typing import Any


def build_recommendations(findings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group concrete findings by rule ID into actionable recommendations."""
    grouped: dict[str, dict[str, Any]] = {}
    for finding in findings:
        rule_id = finding["rule_id"]
        entry = grouped.get(rule_id)
        if entry is None:
            entry = {
                "rule_id": rule_id,
                "source": finding["source"],
                "severity": finding["severity"],
                "category": finding["category"],
                "explanation": finding["explanation"],
                "recommended_improvement": finding["recommended_improvement"],
                "count": 0,
                "lines": [],
            }
            grouped[rule_id] = entry
        entry["count"] += 1
        line = finding["start_line"]
        if line not in entry["lines"]:
            entry["lines"].append(line)
    for entry in grouped.values():
        entry["lines"].sort()
    return list(grouped.values())


def _diff_number(before: float | None, after: float | None) -> int | float | None:
    if before is None or after is None:
        return None
    value = after - before
    return round(value, 6) if isinstance(value, float) else value


def _span_lines(func: dict[str, Any]) -> int:
    return int(func["end_line"]) - int(func["start_line"]) + 1


def _match_functions(
    before_result: dict[str, Any],
    after_result: dict[str, Any],
) -> dict[str, list[dict[str, Any]]]:
    if before_result["status"] == "invalid" or after_result["status"] == "invalid":
        return {"matched": [], "added": [], "removed": [], "ambiguous": []}

    before_by_name: dict[str, list[dict[str, Any]]] = defaultdict(list)
    after_by_name: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for func in before_result["functions"]:
        before_by_name[func["name"]].append(func)
    for func in after_result["functions"]:
        after_by_name[func["name"]].append(func)

    matched: list[dict[str, Any]] = []
    added: list[dict[str, Any]] = []
    removed: list[dict[str, Any]] = []
    ambiguous: list[dict[str, Any]] = []

    for name in sorted(set(before_by_name) | set(after_by_name)):
        before_items = before_by_name.get(name, [])
        after_items = after_by_name.get(name, [])
        if len(before_items) > 1 or len(after_items) > 1:
            ambiguous.append(
                {
                    "name": name,
                    "before_count": len(before_items),
                    "after_count": len(after_items),
                    "before_functions": before_items,
                    "after_functions": after_items,
                }
            )
        elif before_items and after_items:
            b_fn, a_fn = before_items[0], after_items[0]
            matched.append(
                {
                    "name": name,
                    "before": b_fn,
                    "after": a_fn,
                    "delta": {
                        "line_span": _span_lines(a_fn) - _span_lines(b_fn),
                        "cyclomatic_complexity": _diff_number(
                            b_fn.get("cyclomatic_complexity"),
                            a_fn.get("cyclomatic_complexity"),
                        ),
                    },
                }
            )
        elif before_items:
            removed.append(before_items[0])
        else:
            added.append(after_items[0])

    return {
        "matched": matched,
        "added": added,
        "removed": removed,
        "ambiguous": ambiguous,
    }


def compare_results(
    before_result: dict[str, Any],
    after_result: dict[str, Any],
) -> dict[str, Any]:
    """Compute signed metric deltas (after - before) and qualified-name matches."""
    both_parsed = before_result["status"] != "invalid" and after_result["status"] != "invalid"
    severity_deltas = (
        {
            level: after_result["severity_counts"][level] - before_result["severity_counts"][level]
            for level in ("low", "medium", "high")
        }
        if both_parsed
        else None
    )
    finding_count_delta = (
        len(after_result["findings"]) - len(before_result["findings"]) if both_parsed else None
    )
    deltas = {
        "health_score": _diff_number(before_result["health_score"], after_result["health_score"]),
        "lines_of_code": _diff_number(
            before_result["lines_of_code"], after_result["lines_of_code"]
        ),
        "function_count": _diff_number(
            before_result["function_count"], after_result["function_count"]
        ),
        "class_count": _diff_number(before_result["class_count"], after_result["class_count"]),
        "maintainability_index": _diff_number(
            before_result["maintainability_index"], after_result["maintainability_index"]
        ),
        "finding_count": finding_count_delta,
        "severity_counts": severity_deltas,
    }
    return {
        "before": before_result,
        "after": after_result,
        "deltas": deltas,
        "function_comparison": _match_functions(before_result, after_result),
        "note": "Metric and score changes do not establish behavioral equivalence.",
    }

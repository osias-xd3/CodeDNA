"""Experimental function-level Radon feature extractor matching the 19 offline columns.

NOTE: Implementing this extractor does NOT validate semantic parity with the published
Sandouka & Aljamaan (2023) CSV release (no source-row links or original extraction script
exist). Live ML inference remains gated off until dataset extraction parity is verified.
"""
from __future__ import annotations

import ast
import math
import textwrap
from typing import Any

OFFLINE_FEATURE_ORDER: tuple[str, ...] = (
    "loc",
    "lloc",
    "scloc",
    "comments",
    "single_comments",
    "multi_comments",
    "blanks",
    "h1",
    "h2",
    "n1",
    "n2",
    "vocabulary",
    "length",
    "calculated_length",
    "volume",
    "difficulty",
    "effort",
    "time",
    "bugs",
)


def _node_span(node: ast.FunctionDef | ast.AsyncFunctionDef, include_decorators: bool) -> tuple[int, int]:
    start = node.lineno
    if include_decorators and node.decorator_list:
        start = min(start, *(dec.lineno for dec in node.decorator_list))
    end = node.end_lineno or start
    return start, end


def _function_slice(lines: list[str], start: int, end: int) -> str:
    raw_slice = "\n".join(lines[start - 1 : end])
    return textwrap.dedent(raw_slice)


def _validate_feature_dict(values: dict[str, float]) -> dict[str, float]:
    ordered: dict[str, float] = {}
    for name in OFFLINE_FEATURE_ORDER:
        if name not in values:
            raise ValueError(f"Missing extracted feature '{name}'.")
        raw = values[name]
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError(f"Extracted feature '{name}' must be numeric.")
        num = float(raw)
        if not math.isfinite(num):
            raise ValueError(f"Extracted feature '{name}' is non-finite ({num!r}).")
        ordered[name] = num
    return ordered


def extract_function_features(
    source: str,
    *,
    include_decorators: bool = True,
) -> list[dict[str, Any]]:
    """Extract the 19 Radon line & Halstead metrics per function/method in source text.

    Returns a list of dicts, one per AST FunctionDef/AsyncFunctionDef, ordered by start_line.
    Each entry reports ``status="ok"`` with ``features`` (ordered 19-key dict) or
    ``status="unavailable"`` with an explicit ``reason`` (never silently substituting zeros
    for unmeasurable/empty Halstead functions).
    """
    if not isinstance(source, str) or not source.strip():
        raise ValueError("Supply nonempty Python source text.")

    try:
        from radon.metrics import h_visit
        from radon.raw import analyze as raw_analyze
    except ImportError as exc:
        raise RuntimeError("Radon is unavailable for feature extraction.") from exc

    normalized = source.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    if normalized.endswith("\n"):
        lines.pop()

    tree = ast.parse(normalized)
    results: list[dict[str, Any]] = []

    pending: list[tuple[ast.AST, tuple[str, ...]]] = [(tree, ())]
    discovered: list[tuple[ast.FunctionDef | ast.AsyncFunctionDef, tuple[str, ...]]] = []
    while pending:
        node, scope = pending.pop()
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            discovered.append((node, scope))
            next_scope = (*scope, node.name)
        elif isinstance(node, ast.ClassDef):
            next_scope = (*scope, node.name)
        else:
            next_scope = scope
        for child in reversed(list(ast.iter_child_nodes(node))):
            pending.append((child, next_scope))

    for node, scope in discovered:
        start, end = _node_span(node, include_decorators=include_decorators)
        qname = ".".join((*scope, node.name))
        snippet = _function_slice(lines, start, end)
        entry: dict[str, Any] = {
            "name": qname,
            "start_line": start,
            "end_line": end,
            "def_line": node.lineno,
            "include_decorators": include_decorators,
            "status": "unavailable",
            "features": None,
            "reason": None,
        }
        try:
            raw_stats = raw_analyze(snippet)
            halstead_report = h_visit(snippet).total
        except (ValueError, SyntaxError, RecursionError, TypeError, ZeroDivisionError) as exc:
            entry["reason"] = f"Radon failed to extract metrics for '{qname}': {exc}"
            results.append(entry)
            continue

        # Training CSV has min(h1, h2, n1, n2) == 1.0 across all 894 rows.
        # Do not silently pass zero-Halstead metrics as valid model inputs.
        if (
            halstead_report.h1 <= 0
            or halstead_report.h2 <= 0
            or halstead_report.N1 <= 0
            or halstead_report.N2 <= 0
        ):
            entry["reason"] = (
                f"Function '{qname}' produced zero Halstead counts "
                f"(h1={halstead_report.h1}, h2={halstead_report.h2}, "
                f"n1={halstead_report.N1}, n2={halstead_report.N2}); "
                "published training table contains only strictly positive Halstead counts (>= 1)."
            )
            results.append(entry)
            continue

        mapped = {
            "loc": raw_stats.loc,
            "lloc": raw_stats.lloc,
            "scloc": raw_stats.sloc,
            "comments": raw_stats.comments,
            "single_comments": raw_stats.single_comments,
            "multi_comments": raw_stats.multi,
            "blanks": raw_stats.blank,
            "h1": halstead_report.h1,
            "h2": halstead_report.h2,
            "n1": halstead_report.N1,
            "n2": halstead_report.N2,
            "vocabulary": halstead_report.vocabulary,
            "length": halstead_report.length,
            "calculated_length": halstead_report.calculated_length,
            "volume": halstead_report.volume,
            "difficulty": halstead_report.difficulty,
            "effort": halstead_report.effort,
            "time": halstead_report.time,
            "bugs": halstead_report.bugs,
        }
        try:
            entry["features"] = _validate_feature_dict(mapped)
            entry["status"] = "ok"
        except (TypeError, ValueError) as exc:
            entry["reason"] = str(exc)
        results.append(entry)

    results.sort(key=lambda item: (item["start_line"], item["name"]))
    return results

"""Static rule catalogue and scoring policy v1."""
from dataclasses import asdict, dataclass


# severity, category, explanation, review suggestion
RULES = {
    "F401": ("low", "unused import", "Ruff found no reference to this imported name.",
             "Check for public re-exports or import-time effects before removing the import."),
    "F841": ("low", "unused variable", "This local binding appears unused.",
             "Review the assignment and preserve any necessary effects of its right-hand side."),
    "SIM103": ("low", "boolean expression", "The branches return opposite Boolean literals.",
               "Consider expressing the condition directly while preserving the Boolean result type."),
    "SIM210": ("low", "boolean expression", "This conditional expression selects Boolean literals.",
               "Consider an explicit truth test if it preserves the intended type and behavior."),
    "SIM211": ("low", "boolean expression", "This conditional expression reverses a truth test.",
               "Consider negating the condition after reviewing its truth-value behavior."),
    "C419": ("low", "comprehension", "An iterable-consuming builtin receives a temporary collection.",
             "Consider a generator after checking evaluation order, side effects and short-circuiting."),
    "DNA001": ("medium", "control flow", "A preceding return or raise exits this statement block.",
               "Check the intended control flow before moving or removing the unreachable statement."),
    "DNA002": ("high", "complexity", "Radon reports more than 10 independent paths in this function.",
               "Review decision points and consider extracting a cohesive helper covered by tests."),
    "PY-SYNTAX": ("high", "syntax", "Python cannot compile this source as a module.",
                  "Review the reported location and the preceding statement, then analyze again."),
}
WEIGHTS = {"low": 5, "medium": 10, "high": 20}


@dataclass(frozen=True)
class Finding:
    rule_id: str
    start_line: int
    end_line: int
    start_column: int
    end_column: int
    description: str

    def record(self):
        severity, category, explanation, improvement = RULES[self.rule_id]
        return dict(asdict(self), source="static analysis", severity=severity, category=category,
                    explanation=explanation, recommended_improvement=improvement)


def summarize(findings, complete):
    # Location distinguishes independent bindings on the same line.
    unique = {}
    for f in findings:
        key = (f.start_line, f.start_column, f.end_line, f.end_column, f.rule_id)
        unique.setdefault(key, f)
    records = [unique[key].record() for key in sorted(unique)]
    counts = {level: sum(f["severity"] == level for f in records) for level in WEIGHTS}
    penalty = sum(WEIGHTS[k] * n for k, n in counts.items())
    return {"findings": records, "health_score": max(0, 100 - penalty) if complete else None,
            "severity_counts": counts}

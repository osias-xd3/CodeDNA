"""Bounded tool adapters. Only the fixed Ruff module is launched."""
import json
import subprocess
import sys

from .findings import Finding


class ToolFailure(Exception):
    """An analyzer could not produce a complete result."""


RUFF_RULES = ("F401", "F841", "SIM103", "SIM210", "SIM211", "C419")


def lint(source):
    command = [sys.executable, "-I", "-m", "ruff", "check", "--isolated", "--no-cache",
               "--no-fix", "--ignore-noqa", "--output-format=json", "--select", ",".join(RUFF_RULES),
               "--stdin-filename", "submission.py", "-"]
    try:
        result = subprocess.run(command, input=source, encoding="utf-8", capture_output=True,
                                timeout=5, check=False)
    except subprocess.TimeoutExpired as exc:
        raise ToolFailure("Ruff exceeded its five-second timeout.") from exc
    except OSError as exc:
        raise ToolFailure("Could not start Ruff.") from exc
    if result.returncode not in (0, 1) or not result.stdout.strip():
        raise ToolFailure("Ruff is missing or returned a tool error.")
    try:
        diagnostics = json.loads(result.stdout)
        if not isinstance(diagnostics, list):
            raise ValueError
        findings = []
        for item in diagnostics:
            rule = item["code"]
            if rule not in RUFF_RULES:
                raise ValueError
            start, end = item["location"], item["end_location"]
            findings.append(Finding(rule, start["row"], end["row"], start["column"],
                                    end["column"], item["message"]))
        return findings
    except (ValueError, KeyError, TypeError) as exc:
        raise ToolFailure("Ruff returned an unsupported diagnostic.") from exc


def radon_metrics(source, functions):
    try:
        from radon.complexity import cc_visit_ast
        from radon.metrics import mi_visit
    except ImportError as exc:
        raise ToolFailure("Radon is unavailable.") from exc
    try:
        complexities = [cc_visit_ast(node)[0].complexity for node in functions]
        return complexities, mi_visit(source, multi=True)
    except (ValueError, SyntaxError, RecursionError, TypeError, IndexError, AttributeError) as exc:
        raise ToolFailure("Radon could not measure this source.") from exc

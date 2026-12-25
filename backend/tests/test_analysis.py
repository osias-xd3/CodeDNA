import importlib.util
import json
from pathlib import Path
import subprocess
from unittest.mock import Mock

import pytest

from app.analysis import InputError, adapters, analyze, engine
from app.analysis.findings import Finding, summarize

EXAMPLES = Path(__file__).resolve().parents[2] / "examples/static"


def example(name):
    return (EXAMPLES / name).read_text()


@pytest.fixture
def isolated_tools(monkeypatch):
    # Deterministic adapters for exercising orchestration and AST-only rules.
    monkeypatch.setattr(engine, "lint", lambda source: [])
    monkeypatch.setattr(engine, "radon_metrics", lambda source, defs: ([1] * len(defs), 95.0))


@pytest.mark.parametrize(("text", "line"), [(example("invalid.py.txt"), 1),
                                            ("x = 2\nreturn x", 2), ("a = '\x00'", 1)])
def test_invalid_module(text, line, monkeypatch):
    monkeypatch.setattr(engine, "lint", lambda _: pytest.fail("Ruff ran on invalid source"))
    result = analyze(text)
    finding, = result["findings"]
    assert result["status"] == "invalid" and result["health_score"] is None
    assert (finding["rule_id"], finding["start_line"]) == ("PY-SYNTAX", line)


@pytest.mark.parametrize("source", [" ", "é" * 52000, "pass\n" * 5001, "a=" + "+" * 900 + "1",
                                    "x=" + "a+" * 150 + "b", "a='\ud800'"])
def test_limits(source):
    with pytest.raises(InputError):
        analyze(source)


def test_same_block_only_and_scopes(isolated_tools):
    source = """class C:
    async def outer(self, flag):
        def inner():
            raise ValueError
            pass
        if flag:
            return 1
            pass
        try:
            return inner()
        finally:
            pass
"""
    result = analyze(source.replace("\n", "\r\n"))
    assert [(f["rule_id"], f["start_line"], f["end_line"]) for f in result["findings"]] == [
        ("DNA001", 5, 5), ("DNA001", 8, 8)]
    assert result["health_score"] == 80
    assert (result["lines_of_code"], result["function_count"], result["class_count"]) == (12, 2, 1)
    assert [f["name"] for f in result["functions"]] == ["C.outer", "C.outer.inner"]


def test_handled_source_is_never_run(tmp_path, isolated_tools):
    marker = tmp_path / "executed"
    text = f"from pathlib import Path\nPath({str(marker)!r}).touch()\nraise RuntimeError"
    result = analyze(text)
    assert result["status"] == "ok" and not marker.exists()


def test_score_deduplicates_by_location_and_clips():
    first = Finding("F401", 1, 1, 8, 9, "unused")
    second = Finding("F401", 1, 1, 11, 12, "unused")
    medium = Finding("DNA001", 5, 5, 1, 5, "unreachable")
    high = Finding("DNA002", 7, 27, 1, 12, "complex")
    result = summarize([first, second, medium, high, first, medium], True)
    assert result["health_score"] == 60
    for f in result["findings"]:
        assert f["source"] == "static analysis"
        assert all(f[k] for k in ("category", "severity", "description", "explanation",
                                   "recommended_improvement"))
    assert summarize([Finding("DNA002", i, i, 1, 2, "") for i in range(1, 7)], True)["health_score"] == 0


def test_ruff_protocol(monkeypatch):
    message = {"code": "F841", "message": "Unused binding",
               "location": {"row": 2, "column": 5}, "end_location": {"row": 2, "column": 6}}
    run = Mock(return_value=subprocess.CompletedProcess([], 1, json.dumps([message])))
    monkeypatch.setattr(adapters.subprocess, "run", run)
    finding, = adapters.lint("def f():\n    x = 1")
    assert (finding.rule_id, finding.start_line, finding.start_column) == ("F841", 2, 5)
    cmd = run.call_args.args[0]
    assert cmd[-1] == "-" and "--isolated" in cmd and "--no-fix" in cmd
    assert run.call_args.kwargs["timeout"] == 5 and "shell" not in run.call_args.kwargs


def test_ruff_timeout_preserves_ast_findings(monkeypatch, isolated_tools):
    monkeypatch.setattr(engine, "lint", adapters.lint)
    monkeypatch.setattr(adapters.subprocess, "run",
                        Mock(side_effect=subprocess.TimeoutExpired("ruff", 5)))
    result = analyze("def f():\n    return\n    pass")
    assert result["status"] == "partial" and result["health_score"] is None
    assert "timeout" in result["tool_errors"]["ruff"]
    assert result["findings"][0]["rule_id"] == "DNA001"


@pytest.mark.parametrize(("code", "stdout"), [(2, "[]"), (0, "broken"), (1, "{}")])
def test_linter_failure(code, stdout, monkeypatch):
    monkeypatch.setattr(adapters.subprocess, "run",
                        Mock(return_value=subprocess.CompletedProcess([], code, stdout)))
    with pytest.raises(adapters.ToolFailure):
        adapters.lint("pass")


def test_complexity_boundary_and_informational_mi(monkeypatch, isolated_tools):
    monkeypatch.setattr(engine, "radon_metrics", lambda s, defs: ([10, 11], 0.0))
    result = analyze("def a(): pass\ndef b(): pass")
    assert result["health_score"] == 80
    assert result["findings"][0]["rule_id"] == "DNA002"


@pytest.mark.skipif(not all(importlib.util.find_spec(m) for m in ("ruff", "radon")),
                    reason="real integration requires installed Ruff and Radon")
def test_examples_with_real_tools(tmp_path, monkeypatch):
    (tmp_path / "ruff.toml").write_text('lint.ignore = ["ALL"]')
    monkeypatch.chdir(tmp_path)
    clean = analyze(example("clean.py"))
    assert clean["status"] == "ok" and clean["health_score"] == 100
    assert clean["functions"][0]["cyclomatic_complexity"] == 1
    assert 0 <= clean["maintainability_index"] <= 100
    complex_result = analyze(example("complex.py"))
    assert complex_result["functions"][0]["cyclomatic_complexity"] == 11
    assert complex_result["health_score"] == 80
    redundant = analyze(example("redundant.py"))
    assert {(f["rule_id"], f["start_line"]) for f in redundant["findings"]} == {
        ("F401", 1), ("F841", 5), ("SIM103", 6), ("C419", 6), ("DNA001", 14)}
    assert redundant["health_score"] == 70

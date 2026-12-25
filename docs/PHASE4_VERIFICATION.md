# Phase 4 verification

**Status: Passed (verified locally in `.venv-phase4`).**

The earlier sandbox run below could not install Ruff or Radon from PyPI, so 1 integration test skipped. Local verification using `.venv-phase4` (CPython 3.14.10) has now completed:

- `radon 6.0.1` and `ruff 0.17.8` are installed and `pip check` reports no broken requirements.
- `.venv-phase4/bin/python -m pytest backend/tests ml/tests -v -rs` passed **25/25** tests (0 failed, 0 skipped, 1 non-blocking `StarletteDeprecationWarning` regarding `httpx` -> `httpx2`), including `test_examples_with_real_tools`.
- Direct analysis of all four files in `examples/static/` returned expected statuses and scores:
  - `clean.py`: `status="ok"`, `health_score=100`, CC `1`, MI `88.56`.
  - `complex.py`: `status="ok"`, `health_score=80`, CC `11`, MI `54.70`, `DNA002` (lines 1–23).
  - `redundant.py`: `status="ok"`, `health_score=70`, MI `73.04`, 5 findings (`F401:1`, `F841:5`, `SIM103:6`, `C419:6`, `DNA001:14`).
  - `invalid.py.txt`: `status="invalid"`, `health_score=null`, `PY-SYNTAX` (line 1, column 24–25).
- Four Ruff lint findings discovered in `backend/` during Phase 5 onboarding (`TRY004` in `adapters.py`, `I001` in `findings.py`, `test_analysis.py`, `test_health.py`) were fixed without disabling rules, and `known-first-party = ["app"]` was added under `[tool.ruff.lint.isort]` in `pyproject.toml`.

## Historical sandbox verification log

Previously, in the offline sandbox environment:

The application environment is .venv, using CPython 3.14.10 and pip 26.2.2.
Its base interpreter is /usr/bin/python3.14 and system site packages are disabled.
The project declares Python >=3.11,<3.15, Ruff >=0.11,<1 and Radon >=6,<7.
Pip reported no configuration files or environment overrides. Ruff uses
sys.executable with isolated Python mode, so dependencies must be installed in
the interpreter environment that runs the application.

Both targeted and full editable installations failed. IPv4 socket creation raised
`PermissionError(1, 'Operation not permitted')`. DNS lookup of pypi.org and
files.pythonhosted.org raised `gaierror(-3, 'Temporary failure in name resolution')`.
The full install failed fetching setuptools with `Failed to resolve 'pypi.org'`.
Pip's final `No matching distribution found` message therefore does not establish
a package-version incompatibility. Compatibility remains unverified.
The virtual environment cannot import pytest, Ruff or Radon.

The 25-test suite was rerun using existing cached Python test packages and a
temporary selector polling workaround for sandbox event-loop wakeups. Results
were 24 passed and 1 skipped. The existing actual-package integration test skipped
because Ruff and Radon were absent. Its skip condition and assertions were retained.
Existing unit tests still use their original adapter doubles. No new dependency
mock was introduced.

All four example files were analyzed through the application virtual environment.
Clean and complex examples returned partial results with null complexity, MI and
health score. The redundant example additionally reported DNA001 on line 14.
The invalid example returned PY-SYNTAX on line 1, column 24, with a null score.
Ruff check was unavailable. No end-to-end package success is claimed.

## Local verification

Run from the project directory on a machine with PyPI access. A fresh environment
avoids carrying the workspace's incomplete installation into this check.

```bash
python3 -m venv .venv-phase4
source .venv-phase4/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]'
python -m pip check
python -c 'import sys, radon; print(sys.executable); print(radon.__version__)'
python -I -m ruff --version
python -m pytest backend/tests/test_analysis.py::test_examples_with_real_tools -v
python -m pytest backend/tests ml/tests -q -rs
python -m ruff check backend
python - <<'PY'
import json
from pathlib import Path
from app.analysis import analyze

for path in sorted(Path("examples/static").iterdir()):
    report = analyze(path.read_text())
    print(path.name)
    print(json.dumps(report, indent=2))
    expected_status = "invalid" if path.name == "invalid.py.txt" else "ok"
    assert report["status"] == expected_status, report["tool_errors"]
PY
```

Use the same activated environment for `python -m uvicorn app.main:app --reload`.
The full suite should show 25 passes with no skipped integration test before
Phase 5 readiness is established.

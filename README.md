# CodeDNA
Undergraduate ML semester project: Python code health analysis and refactoring recommendations.

The static analysis engine, FastAPI backend (`GET /api/health`, `POST /api/analyze`, `POST /api/compare`, `GET /api/evaluation`), offline Long Method training artifacts (`ml/artifacts/`), and React frontend (Analyzer, Compare, Model Lab) are implemented. Live ML source predictions remain explicitly disabled (`live_validated: false`, `live_predictions_available: false`) pending extraction parity verification.

## Installation
From the project root, using Python 3.11–3.14 (3.12/3.13 preferred for dependency compatibility) and Node 22.12+:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]'
npm --prefix frontend install
```
If `venv`/`ensurepip` is missing, install your distribution's Python venv/pip packages first (Debian/Ubuntu: `sudo apt-get install python3-venv python3-pip`), or use a Python installation that includes them. System package installation may require administrator access.

Run in separate terminals from the project root:

```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```bash
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

Open the Vite URL printed in the terminal (normally http://127.0.0.1:5173). API docs: http://127.0.0.1:8000/docs. `/api` is proxied during development; production hosting is outside this scaffold.

## Analyze a file as text

With the backend dependencies installed, run this from the project root:

```bash
python -c 'import json, sys; from app.analysis import analyze; print(json.dumps(analyze(sys.stdin.read()), indent=2))' < examples/static/redundant.py
```

See [the static rule and scoring policy](docs/ARCHITECTURE.md#static-analysis-engine) and
[examples](examples/static/). Read the returned status before interpreting a score.

## Checks
```bash
.venv-phase4/bin/python -m pytest backend/tests ml/tests -v
.venv-phase4/bin/python -m ruff check backend
npm --prefix frontend run build
```

Dependency ranges are configured; dependency locks must be generated and retained after successful installation. Do not claim reproducible training until dependencies and real dataset provenance are recorded.

See [architecture](docs/ARCHITECTURE.md), [one-day plan](docs/PLAN.md), [design](docs/DESIGN.md) and [contributor instructions](AGENTS.md).

## Environment inspection
Initial workspace had no application files. Available: Python 3.14.10, Node 26.15.1, npm 12.2.3. Python pip was absent; Python 3.12/3.13 were not found on PATH. The reserved `.git` directory was not a valid Git repository and was left untouched.

Verification completed: virtual environment creation (pip 26.2.2 available inside it), Python source syntax parsing, TOML/JSON parsing, required-file checks and Node syntax check of the Vite configuration passed. Dependency installation failed because this environment could not resolve pypi.org and registry.npmjs.org. Consequently Pytest, Ruff, the frontend build and browser/runtime verification have not run; dependency compatibility is not yet verified. No lockfiles were generated.

Frontend configuration follows the [Vite guide](https://vite.dev/guide/) and [Tailwind Vite integration](https://tailwindcss.com/docs/installation/using-vite).

## Phase 3 offline experiment

The verified Long Method table, baseline validation results and training workflow are documented in [the ML guide](ml/README.md). The published metric schema is restricted to offline experiments.

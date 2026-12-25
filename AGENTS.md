# CodeDNA contributor instructions
Build a one-day undergraduate MVP. Keep changes small and testable.

- Preserve existing work; inspect files before editing.
- Keep HTTP handling in backend/app/api, static analysis in analysis, inference in ml, and presentation in frontend/src.
- Never execute, import, eval, or exec submitted Python. Ruff may analyze text through stdin with a fixed command, no shell or project config discovery.
- No authentication, database, LLM API, Docker, repository scanning, or automatic code rewriting/execution.
- Never fabricate datasets, labels, trained artifacts, predictions, or evaluation metrics. Missing artifacts must be explicitly unavailable.
- Health scores are documented heuristics, not model confidence. Long Method classification is supervised and function-level.
- Load Joblib artifacts only from trusted local training output under `ml/artifacts/`; never accept uploaded model files.
- Test parsing, line locations, API validation, scoring boundaries, missing-model behavior, and feature parity as these are implemented.
- Run `.venv-phase4/bin/python -m pytest backend/tests ml/tests -v` and `.venv-phase4/bin/python -m ruff check backend` after backend changes; run `npm run build` in frontend after UI changes.
- Current phase: Finalized for submission (`README.md`, `docs/PROJECT_REPORT.md`, `docs/INSTALLATION_GUIDE.md`, `docs/DEMO_SCRIPT.md`, `docs/VIVA_PREPARATION.md`, `docs/TEST_REPORT.md`, populated `ml/notebooks/long_method.ipynb`, interactive offline **ML Prediction Lab** in Model Lab, `40/40` pytest passing, Ruff clean, Vite build passing). Offline Long Method training artifacts live in `ml/artifacts/` with `live_validated: false` and `live_predictions_available: false`. Manual Firefox visual QA checklist remains unchecked pending user browser verification.

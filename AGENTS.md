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
- Current phase: Phase 11 Part C Advanced ML Features on branch `ml-compliance` (exact Decision Tree path explainability in `backend/app/ml/explain.py` with `100%` fidelity across `163 × 5 = 815` checks, prediction reliability diagnostics in `backend/app/ml/reliability.py` covering 653-row training-only distribution profile + 5-model disagreement + `±0.05` heuristic threshold sensitivity with no composite confidence score, evaluation script `ml/advanced_eval.py` + artifacts under `ml/artifacts/advanced_features/`, `POST /api/evaluation/explain`, `POST /api/evaluation/reliability`, `GET /api/evaluation/reference-profile`, `ExplainabilityPanel.jsx` & `ReliabilityPanel.jsx` integrated into `PredictionLab.jsx`, docs in `docs/PART_C_ADVANCED_FEATURES.md`, `93/93` pytest passing, Ruff clean, Vite build passing). `live_validated: false`, `live_predictions_available: false`, `holdout_reused: true`, dataset count gap (894 < 1,000 original rows) remains unresolved, Phase 12 final packaging not started, and manual Firefox visual QA checklist remains unchecked.

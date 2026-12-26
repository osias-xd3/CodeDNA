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
- Current phase: Phase 10 Part B Compliance on branch `ml-compliance` (multi-model inference allowlist across all 5 saved pipelines under `ml/artifacts/models/*.joblib` with `decision_tree` default and mtime/size caching, adjustable classification threshold `[0.00, 1.00]` default `0.50` using `classes_` ordering, `GET /api/evaluation/models`, optional `model_id`/`threshold` on `POST /api/analyze` and `POST /api/evaluation/predict`, experimental Radon `6.0.1` extractor in `backend/app/analysis/features.py` + audit in `docs/LIVE_FEATURE_VALIDATION.md`, Part B UI controls preserving existing design in `PredictionLab.jsx`/`AnalyzerPage.jsx`/`ModelLabPage.jsx`, `81/81` pytest passing, Ruff clean, Vite build passing). `live_validated: false`, `live_predictions_available: false`, `holdout_reused: true`, dataset count gap (894 < 1,000 original rows) remains unresolved, Part C not started, and manual Firefox visual QA checklist remains unchecked.

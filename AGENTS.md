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
- Current phase: Phase 9 Core ML Improvements on branch `ml-compliance` (training-only EDA in `ml/eda.py` + 7 charts under `ml/artifacts/eda/`, KNN and SVM added alongside LR/DT/RF with scaling inside CV folds, all 5 fitted pipelines saved under `ml/artifacts/models/*.joblib`, backward-compatible `ml/artifacts/model.joblib` preserved as CV winner `decision_tree`, updated/executed `ml/notebooks/long_method.ipynb`, dataset alternatives audit in `docs/DATASET_ALTERNATIVES.md`, `44/44` pytest passing, Ruff clean across backend & ML, Vite build passing without modifying frontend design). `live_validated: false`, `live_predictions_available: false`, `holdout_reused: true`, dataset count gap (894 < 1,000 original rows) remains unresolved, and manual Firefox visual QA checklist remains unchecked.

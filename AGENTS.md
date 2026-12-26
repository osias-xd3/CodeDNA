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
- Current phase: Phase 12 Final Verification, Viva Preparation & Submission Readiness on branch `ml-compliance` (Phases 9 `6403eb4`, 10 `4684f03`, 11 `3247631` verified; `93/93` pytest passing, Ruff clean, Vite build passing, all 5 `.joblib` pipelines replay exact holdout metrics, Part B 5×5 matrix verified, Part C artifacts verified, notebook 37 cells / 14 code cells / 13 PNGs / 0 errors; added `docs/FINAL_COMPLIANCE_AUDIT.md`, `docs/FINAL_VERIFICATION_REPORT.md`, `docs/SUBMISSION_CHECKLIST.md`, updated `docs/VIVA_PREPARATION.md`, `docs/DEMO_SCRIPT.md`, `docs/INSTALLATION_GUIDE.md`, and `docs/PROJECT_REPORT.md`). Unresolved academic blockers: dataset count gap (`894` < `1,000` original rows), `live_validated: false`, `live_predictions_available: false`, `holdout_reused: true`, group/AI-acknowledgment placeholders in `PROJECT_REPORT.md`, provisional ZIP naming, and unchecked manual Firefox QA checklist.

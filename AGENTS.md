# CodeDNA contributor instructions
Build a one-day undergraduate MVP. Keep changes small and testable.

- Preserve existing work; inspect files before editing.
- Keep HTTP handling in backend/app/api, static analysis in analysis, inference in ml, and presentation in frontend/src.
- Never execute, import, eval, or exec submitted Python. Ruff may analyze text through stdin with a fixed command, no shell or project config discovery.
- No authentication, database, LLM API, Docker, repository scanning, or automatic code rewriting/execution.
- Never fabricate datasets, labels, trained artifacts, predictions, or evaluation metrics. Missing artifacts must be explicitly unavailable.
- Health scores are documented heuristics, not model confidence. Long Method classification is supervised and function-level.
- Load Joblib artifacts only from trusted local training output; never accept uploaded model files.
- Test parsing, line locations, API validation, scoring boundaries, missing-model behavior, and feature parity as these are implemented.
- Run `python -m pytest` and `python -m ruff check backend` after backend changes; run `npm run build` in frontend after UI changes.
- Current phase is scaffolding only. Do not implement planned features without a subsequent request.

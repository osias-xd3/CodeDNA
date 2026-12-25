# One-day implementation plan
Scaffolding is the current deliverable. The following work is not implemented.

| Time budget | Work | Exit check |
| --- | --- | --- |
| Hours 0–1 | Install dependencies, confirm dataset provenance and label availability | Health endpoint and UI build; dataset decision recorded |
| Hours 1–3 | AST/Radon features, isolated Ruff adapter, normalized findings | Fixtures cover syntax errors, async/nested functions, locations, tool errors |
| Hours 3–4 | Versioned heuristic scoring and recommendation templates | Bounds, repeatability and per-rule mapping tests |
| Hours 4–6 | Real-data preparation, grouped split, baseline and classifier | Reproducible training; honest held-out metrics; feature parity |
| Hours 6–8 | Analysis API, paste and .py input UI | Limits, errors, findings and missing-model states tested |
| Hours 8–9 | Before/after comparison | Independent results and unambiguous deltas |
| Hours 9–10 | Evaluation dashboard with Recharts | Real metrics rendered or explicit unavailable state |
| Hours 10–12 | Integration tests, demo rehearsal and report | Clean install/build, documented limitations |

Critical dependency: a legitimate labeled dataset is not provided. If it cannot be obtained in time, finish the static analyzer and document the supervised component as blocked. Do not manufacture evidence to mark it complete.

Keep scope fixed: no accounts, database, LLM API, Docker, repository scanning, code execution or automatic refactoring. Defer tuning, editor libraries, background jobs and additional smell classes.

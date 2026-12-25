# Architecture
The static analysis engine, FastAPI backend routes (`/api/health`, `/api/analyze`, `/api/compare`, `/api/evaluation`), and read-only ML evaluation loader are implemented. The offline Long Method experiment is trained on the published-table schema under `ml/artifacts/` with live source predictions explicitly disabled (`live_validated: false`, `live_predictions_available: false`). Frontend UI pages remain pending (Phase 6).

One React application and one synchronous FastAPI service. No persistence or job queue.
Browser file upload reads one UTF-8 .py file into the same text input used for paste; the API receives JSON, avoiding a second multipart path.

## Boundaries
- `backend/app/api`: request validation, HTTP responses, orchestration only.
- `backend/app/analysis`: AST feature extraction, Ruff adapter, Radon metrics, deterministic scoring and recommendation templates. No FastAPI imports.
- `backend/app/ml`: shared feature schema, offline training/evaluation and trusted Joblib inference. No UI or HTTP logic.
- `frontend/src/api`: API client; `components`: reusable presentation; `pages`: Analyze, Compare, Evaluation.
- `data/raw`: verified Long Method CSV for the offline experiment.
- `ml/artifacts`: single authoritative location for trained offline model pipeline (`model.joblib`), metadata (`model_metadata.json`), evaluation metrics (`metrics.json`), offline schema (`feature_schema.json`), comparison CSV/plots, and confusion matrix image. (The top-level `artifacts/` directory is unused.)

## Implemented HTTP contracts
- `GET /api/health`: liveness check returning `{"status": "ok", "stage": "phase5"}`.
- `POST /api/analyze`: `{code, filename?}` -> static analysis report (`status`, `lines_of_code`, `score_version`, `functions`, `function_count`, `class_count`, `maintainability_index`, `tool_errors`, `findings`, `health_score`, `severity_counts`), sanitized display `filename`, grouped `recommendations`, `model_status`, `live_predictions_available` (`false` until live feature extraction parity is verified), and `predictions` (`[]`). `InputError` maps to HTTP 422; syntax errors return HTTP 200 with `status: "invalid"` and `health_score: null`.
- `POST /api/compare`: `{before, after, before_filename?, after_filename?}` -> two full analysis payloads, signed metric/score deltas (`after - before`, `null` when unavailable/invalid), qualified-name function matching (`matched`, `added`, `removed`, `ambiguous`), and an explicit note that deltas do not establish behavioral equivalence.
- `GET /api/evaluation`: reads `ml/artifacts/` and returns `available`, `status` (`offline_table_only`, `baseline_cv_only`, or `unavailable`), `training_status`, `live_validated`, `live_predictions_available`, dataset/split summary, feature schema compatibility status, CV fold/mean/SD metrics, held-out test metrics with confusion matrices, and artifact file list.
- `GET /api/evaluation/examples`: returns the reproducibly exported subset of 6 sealed holdout rows (`ml/artifacts/holdout_examples.json`, CC BY 4.0 attributed) for the Model Lab tabular demonstration.
- `POST /api/evaluation/predict`: accepts exact 19 ordered numeric tabular features (`{features: {...}}`), validates against `ml/artifacts/feature_schema.json` (HTTP `422` on missing/extra/non-finite/bool values; HTTP `503` if model unavailable), runs the trusted local Decision Tree pipeline (`ml/artifacts/model.joblib`), and returns `{prediction, label, probabilities, scope: "offline_table_only", demo_label: "Metric-based ML classification demonstration.", live_validated: false, live_predictions_available: false}`.
Findings carry tool/rule, severity, message, 1-based start/end line and optional column. Normalize tool locations once. Syntax errors yield located validation responses, no misleading score. Empty input is a validation error; valid code without functions has no predictions.

## Safety and limits
Treat source strictly as text. Set 100 KiB UTF-8 input and 5,000-line limits, with bounded AST depth/work and Ruff timeout. Ruff uses stdin, fixed arguments, `--isolated`, JSON output, no shell, no fixes. Distinguish lint violations from tool failure. Do not log source or retain uploads. Development proxy avoids broad CORS; bind local servers to loopback. No execution of submitted code.

## ML protocol
Long Method is binary classification per function (including async functions and class methods). Shared AST/Radon extraction supplies source span, logical statements, argument count, branching, maximum nesting, return count and cyclomatic complexity. Define nested-function ownership consistently and version feature order/schema.
Use a real dataset with traceable origin, license, label definition, class counts and function/project identifiers. Prefer human-reviewed labels; threshold-generated labels are weak supervision and must be disclosed, never presented as independently established ground truth.
Deduplicate before splitting; split by source project/file to prevent leakage. Fit preprocessing only on training data. Start with DummyClassifier and a standardized logistic regression pipeline; fix random seed and record split membership. Report positive-class precision/recall/F1, support and confusion matrix on untouched test data, including zero-division handling. No claim of generalization from tiny or single-class splits. Record dependencies, dataset hash, feature version and model version beside artifacts.
If data or model is absent/incompatible, static analysis remains available and ML is explicitly unavailable. Never substitute a length threshold while labeling it ML.

## Static analysis engine

Call `app.analysis.analyze(source)` with one module as text. The result is JSON-compatible.
Physical LOC counts lines including comments and blank lines. A final newline terminates a line.
Function and class counts include nested definitions, methods and async functions. Function records
carry a dotted lexical name and a 1-based inclusive line span. Columns count Unicode characters
starting at 1, with exclusive end columns. The parser uses the host Python grammar.
Compilation checks scope constraints such as a top-level return. No code object is run.

Radon measures each function AST with `cc_visit_ast` and the whole source with
`mi_visit(multi=True)`. MI is informational. Ruff reads standard input under a fixed filename
in isolated mode, with caching and fixes disabled, inline noqa suppressions ignored, and a five-second timeout. The engine requests
stable lint rules and uses a catalogue for explanations and suggested improvements.
AST reachability checks each statement list independently, reporting direct siblings after an
unconditional return or raise. It does not infer termination across branches or finally blocks.

| ID | Severity | Finding |
| --- | --- | --- |
| F401, F841 | Low | Unused import or local binding |
| SIM103, SIM210, SIM211 | Low | Boolean branches or conditional expressions |
| C419 | Low | Unnecessary comprehension in a supported builtin such as any or all |
| DNA001 | Medium | Unreachable statement in the same block |
| DNA002 | High | Function cyclomatic complexity greater than 10 |
| PY-SYNTAX | High | Invalid module, score unavailable |

Policy `static-v1`: deduplicate by rule ID and exact source span. Start at 100 and subtract
5 per low, 10 per medium and 20 per high finding, with a floor of 0. The result includes the
severity counts. Only completed static checks contribute. MI and ML predictions carry zero weight.

Valid complete runs return `ok`. A failed tool returns `partial` with tool errors, available
metrics and findings, and a null score. Invalid Python returns `invalid` with a located syntax
diagnostic and a null score. Empty input and resource violations raise `InputError`. Limits are
100 KiB UTF-8, 5,000 physical lines, 800 tokens per logical line, 25,000 AST nodes and depth 100.
The engine uses no file paths supplied by the caller. Examples are in `examples/static/`.

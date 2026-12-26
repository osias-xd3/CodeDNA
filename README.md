# CodeDNA

**Python Code Health Analyzer, Refactoring Comparison Workbench & Offline Long Method ML Study**  
Undergraduate Machine Learning Semester Project

CodeDNA combines deterministic static analysis (Python AST, Radon, and isolated Ruff) with a reproducible offline supervised machine learning experiment on the published **Python Long Method Smell Dataset** (Sandouka & Aljamaan, 2023). The application exposes a FastAPI backend and a dark-mode React workbench (**Analyzer**, **Compare**, and **Model Lab**).

> **Important integrity boundary — four distinct modes:**
>
> | Mode | Status | Details |
> |---|---|---|
> | Live static source-code analysis | **Available** | AST, Radon, and isolated Ruff analyze pasted/uploaded `.py` text and compute the deterministic `static-v1` heuristic score (never ML confidence). |
> | Offline supervised ML evaluation | **Available** | Reproducible CV and held-out test metrics from `ml/artifacts/` on the published Zenodo CSV (`scope: "offline_table_only"`). |
> | Interactive classification of numerical dataset features | **Available** | **ML Prediction Lab** in Model Lab runs `ml/artifacts/model.joblib` on 6 sealed holdout rows or edited 19-feature vectors (*“Metric-based ML classification demonstration.”*). |
> | Live source-code ML inference | **Unavailable** | Explicitly disabled (`live_validated: false`, `live_predictions_available: false`) because live AST extraction parity with the published CSV cannot be verified. |

---

## Problem Statement & Objectives

Developers and students writing Python often introduce maintainability issues (unused code, redundant boolean branches, unreachable statements, overly complex functions) that are tedious to catch consistently by hand. Existing linters flag individual issues, while research papers train ML classifiers on software metrics — yet the two rarely sit in one transparent tool.

**Objectives:**
1. Analyze pasted or uploaded `.py` modules safely as text (never executing or importing submitted code) and return located findings, rule explanations, improvement suggestions, and a deterministic `static-v1` health score.
2. Compare original and revised Python snapshots side-by-side using signed metric deltas, rule-level diffs, and qualified-name function matching.
3. Reproducibly train, cross-validate, compare, and inspect supervised **Long Method** classifiers against simple baselines (`majority`, `loc_50`) using honest, non-leaking deduplication and stratified holdout evaluation.
4. Clearly separate verified offline ML evaluation from live inference readiness, refusing to fabricate predictions or substitute length thresholds as ML.

---

## Core Features

- **Analyzer (`POST /api/analyze`):** Line-numbered UTF-8 code editor, `.py` file upload (extension/UTF-8/100 KiB validation), built-in sample files (`redundant.py`, `complex.py`, `clean.py`, `invalid.py.txt`), SVG health-score gauge with penalty breakdown, LOC/function/class/complexity/MI readouts, jump-to-line findings list with severity filters, grouped recommendations, located syntax error reporting, partial-tool-failure handling, and explicit ML-unavailable notice.
- **Compare (`POST /api/compare`):** Dual Before/After editors with `.py` uploads, built-in refactoring pairs, Swap/Reset/Clear controls, color-coded signed metric deltas (`—` when unavailable), severity deltas, rule-level resolved/introduced diff table, qualified-name function matching (`matched`, `added`, `removed`, `ambiguous`), and an explicit behavioral-equivalence disclaimer.
- **Model Lab (`GET /api/evaluation`, `GET /api/evaluation/examples`, `POST /api/evaluation/predict`):** Real artifacts loaded directly from `ml/artifacts/` — dataset provenance, class distribution chart, segmented **Held-Out Test** vs **5-Fold CV Mean** toggle, Recharts model comparison chart and 4-decimal metrics table, interactive 2×2 confusion matrix, offline 19-feature schema, honest unavailable notice for feature importance, environment versions, known limitations, and the interactive **ML Prediction Lab** (*“Metric-based ML classification demonstration.”*) over 6 deterministic sealed holdout rows (`ml/artifacts/holdout_examples.json`).
- **Part C — Explainable AI & Prediction Reliability (`ml-compliance`):**
  - Exact scikit-learn Decision Tree decision-path extraction (`POST /api/evaluation/explain`, embedded in `POST /api/evaluation/predict` for `decision_tree`), global Gini feature importances, and path-linked refactoring hints (`ExplainabilityPanel.jsx`). Non-tree models explicitly report `available: false` and offer a separate clearly labeled Decision Tree reference lookup.
  - Three separate reliability diagnostics (`POST /api/evaluation/reliability`, `GET /api/evaluation/reference-profile`, `ReliabilityPanel.jsx`): training-distribution compatibility against the 653-row training profile, 5-model disagreement at the shared threshold, and `±0.05` heuristic threshold sensitivity — with no fabricated composite confidence score.
- **API Endpoints (`GET /api/evaluation/models`, `POST /api/evaluation/predict`, `POST /api/analyze`):**
  - `GET /api/evaluation/models` lists all 5 allowlisted saved pipelines (`decision_tree` default, `logistic_regression`, `random_forest`, `knn`, `svm`), real availability status, and CV/reused-holdout summaries loaded from `ml/artifacts/`.
  - `POST /api/evaluation/predict` accepts optional `model_id` (default `"decision_tree"`) and `threshold` (`0.00–1.00`, default `0.50`). Returns `positive_probability` (using `pipeline.classes_` ordering), unchanged `probabilities`, applied `threshold`, final `prediction` (`1` iff `prob_pos >= threshold`), `warnings`, and `live_validated: false`.
  - `POST /api/analyze` accepts optional `model_id` and `threshold` (validated strictly against the allowlist and `[0.0, 1.0]`), returns `ml_config`, and keeps `live_predictions_available: false` and `predictions: []` until live feature parity is established.
- **Live Feature Validation Audit:** See [docs/LIVE_FEATURE_VALIDATION.md](docs/LIVE_FEATURE_VALIDATION.md) and [`backend/app/analysis/features.py`](backend/app/analysis/features.py) for the 19-feature compatibility matrix, Radon `6.0.1` empirical checks against all 894 CSV rows, and 10-fixture test results.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 4, Lucide React, Recharts 3 |
| Backend | Python 3.11–3.14 (verified on 3.14.10), FastAPI, Uvicorn, Pydantic |
| Static Analysis | Python `ast` & `tokenize`, Radon 6 (`cc_visit_ast`, `mi_visit`), Ruff (isolated stdin subprocess) |
| Machine Learning | Scikit-learn, Pandas, NumPy, SciPy, Joblib, Matplotlib |
| Testing & Lint | Pytest, HTTPX (`TestClient`), Ruff, Python `unittest` |

---

## System Architecture

```text
React + Vite Frontend (127.0.0.1:5173)
  ├── AnalyzerPage   ──► POST /api/analyze
  ├── ComparePage    ──► POST /api/compare
  └── ModelLabPage   ──► GET  /api/evaluation
  └── Header Health  ──► GET  /api/health
           │ (Vite /api proxy)
           ▼
FastAPI Backend (127.0.0.1:8000)
  ├── backend/app/api/        HTTP schemas, validation, comparison & route orchestration
  ├── backend/app/analysis/   Pure AST/Radon/Ruff static engine (no FastAPI imports)
  └── backend/app/ml/         Read-only loader for trusted local ml/artifacts/
           │
           ▼
Offline ML Pipeline (ml/)
  ├── data/raw/Python_LongMethodSmell_Dataset.csv  (ignored by Git; CC BY 4.0)
  ├── ml/train.py                                  (reproducible CV + holdout pipeline)
  └── ml/artifacts/                                (model.joblib, metrics.json, plots, schemas)
```

Design boundaries: no authentication, no database, no LLM API, no Docker, no repository scanning, and no automatic rewriting or execution of submitted code.

---

## Dataset Source, Citation & Feature Engineering

- **Source:** Rana Sandouka and Hamoud Aljamaan (2023), *Python code smells detection using conventional machine learning models*, PeerJ Computer Science 9:e1370 ([doi:10.7717/peerj-cs.1370](https://doi.org/10.7717/peerj-cs.1370)).
- **Deposit & License:** Zenodo v1 ([doi:10.5281/zenodo.7512516](https://zenodo.org/records/7512516)), **CC BY 4.0**. Retain attribution when sharing derivatives.
- **File:** `data/raw/Python_LongMethodSmell_Dataset.csv` (85,896 bytes, excluded from Git via `.gitignore`; acquisition instructions in [ml/data/README.md](ml/data/README.md)).
- **Integrity hashes:**
  - MD5: `3d5df05e8ac70983d5f6bf95b4c53eb9`
  - SHA-256: `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`
- **Counts:** 894 raw rows × 20 columns (0 missing/nonnumeric/nonfinite cells); 209 positive (23.38%) / 685 negative (76.62%). *(Note: although the 2023 PeerJ article text describes 1,000 samples / 200 positive, both official mirrors — Zenodo v1 and `hjamaan/PythonCodeSmellsDatasets` — host the identical 85,896-byte, 894-row CSV, and the authors' 2025 IJSEKE paper likewise reports 894 Long Method samples. The reason for the 106-row difference is not documented in the paper or Zenodo metadata; see [docs/DATASET_REPORT.md](docs/DATASET_REPORT.md).)*
- **Target column (verbatim, trailing space):** `'Experince Based '` (`1` = Long Method, `0` = Non-smelly).
- **Offline feature schema (`ml/offline_schema.json`, v1.0.0 — 19 numeric features):**
  - 7 line metrics: `loc`, `lloc`, `scloc`, `comments`, `single_comments`, `multi_comments`, `blanks`
  - 12 Halstead metrics: `h1`, `h2`, `n1`, `n2`, `vocabulary`, `length`, `calculated_length`, `volume`, `difficulty`, `effort`, `time`, `bugs`
- **Preprocessing & leakage prevention:**
  - Exact duplicate metric vectors collapsed prior to splitting (`894 → 816` unique rows; `78` excess rows removed, `0` label conflicts).
  - Row order excluded (all positives precede all negatives in the raw CSV).
  - `StandardScaler` fit inside each training fold only (for Logistic Regression).
  - Live feature schema (`ml/feature_schema.json`, v0.1.0) remains `blocked_pending_extraction_evidence` with `ordered_features: []`.

See [docs/DATASET_REPORT.md](docs/DATASET_REPORT.md) for the complete provenance audit.

---

## Machine Learning Algorithms & Actual Evaluation Results

Run `.venv-phase4/bin/python -m ml.train` (seed `42`). The split reserves **163** holdout rows (`121` negative, `42` positive) and assigns **653** rows (`486` negative, `167` positive) to 5 stratified validation folds (`[131, 131, 131, 130, 130]`). Zero overlap between train and test partitions is verified automatically.

- **Pre-registered selection rule:** highest 5-fold CV mean positive-class **F1**, then **MCC**, then search order.
- **CV winner & preserved active model:** `decision_tree` (`max_depth=6`, `min_samples_leaf=5`, `model_version=1.0.0`), saved both at `ml/artifacts/models/decision_tree.joblib` and as backward-compatible `ml/artifacts/model.joblib`.
- **All 5 fitted model pipelines saved separately** under `ml/artifacts/models/` (`logistic_regression.joblib`, `decision_tree.joblib`, `random_forest.joblib`, `knn.joblib`, `svm.joblib`), with `StandardScaler` fit strictly inside training folds for LR, KNN, and SVM.
- **Training-only EDA:** `.venv-phase4/bin/python -m ml.eda` produces 7 charts plus `training_summary.csv` and `eda_facts.json` under `ml/artifacts/eda/` (embedded with interpretations in [ml/notebooks/long_method.ipynb](ml/notebooks/long_method.ipynb)).
- **Training environment:** Python `3.14.10`, `scikit-learn 1.10.0`, `numpy 2.5.5`, `scipy 1.18.1`, `pandas 3.1.2`, `joblib 1.6.0`, `matplotlib 3.11.2`, `threadpoolctl 3.8.0`.

### 5-Fold Training Cross-Validation (Mean ± Population SD)

| Candidate | Accuracy | Precision | Recall | F1 | MCC |
|---|---:|---:|---:|---:|---:|
| `majority` (baseline) | 0.7443 ± 0.0032 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 |
| `loc_50` (baseline) | 0.7887 ± 0.0116 | 0.5493 ± 0.0161 | 0.9761 ± 0.0119 | 0.7027 ± 0.0117 | 0.6139 ± 0.0137 |
| `logistic_regression` | 0.9327 ± 0.0146 | 0.8343 ± 0.0377 | 0.9225 ± 0.0297 | 0.8755 ± 0.0250 | 0.8321 ± 0.0342 |
| **`decision_tree` (CV winner)** | **0.9526 ± 0.0139** | **0.9104 ± 0.0313** | **0.9043 ± 0.0344** | **0.9070 ± 0.0277** | **0.8755 ± 0.0370** |
| `random_forest` | 0.9510 ± 0.0091 | 0.8980 ± 0.0431 | 0.9162 ± 0.0349 | 0.9056 ± 0.0163 | 0.8739 ± 0.0224 |
| `knn` | 0.9143 ± 0.0194 | 0.8862 ± 0.0753 | 0.7729 ± 0.0601 | 0.8222 ± 0.0381 | 0.7721 ± 0.0527 |
| `svm` | 0.9357 ± 0.0177 | 0.8198 ± 0.0452 | 0.9642 ± 0.0115 | 0.8855 ± 0.0283 | 0.8473 ± 0.0371 |

### Reused Held-Out Test Set (`n = 163`, `[[TN, FP], [FN, TP]]`)

| Candidate | Accuracy | Precision | Recall | F1 | MCC | Confusion Matrix |
|---|---:|---:|---:|---:|---:|---|
| `majority` (baseline) | 0.7423 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | `[[121, 0], [42, 0]]` |
| `loc_50` (baseline) | 0.7914 | 0.5556 | 0.9524 | 0.7018 | 0.6059 | `[[89, 32], [2, 40]]` |
| `logistic_regression` | 0.9448 | 0.8367 | 0.9762 | 0.9011 | 0.8680 | `[[113, 8], [1, 41]]` |
| **`decision_tree` (selected by CV)** | **0.9448** | **0.9024** | **0.8810** | **0.8916** | **0.8546** | **`[[117, 4], [5, 37]]`** |
| `random_forest` | 0.9632 | 0.9286 | 0.9286 | 0.9286 | 0.9038 | `[[118, 3], [3, 39]]` |
| `knn` | 0.9264 | 0.8571 | 0.8571 | 0.8571 | 0.8076 | `[[115, 6], [6, 36]]` |
| `svm` | 0.9448 | 0.8235 | 1.0000 | 0.9032 | 0.8731 | `[[112, 9], [0, 42]]` |

*(Holdout reuse disclosure: the 163-row stratified holdout split was previously evaluated during Phase 5 and is reused strictly for comparison in Phase 9; no hyperparameters or model selections were tuned against it. Per the pre-registered CV selection rule, `decision_tree` is retained as `ml/artifacts/model.joblib`.)*

---

## Static Analysis & Code Health Scoring (`static-v1`)

Limits enforced before parsing: **100 KiB UTF-8**, **5,000 physical lines**, **800 tokens per logical line**, **25,000 AST nodes**, **AST depth 100**, and a **5-second Ruff timeout**. Ruff runs via stdin in isolated mode (`-I`, `--isolated`, `--no-cache`, `--no-fix`, `--ignore-noqa`) with no shell or project config discovery.

| Rule ID | Source | Severity | Penalty | Description |
|---|---|---|---:|---|
| `F401`, `F841` | Ruff | Low | −5 | Unused import or local binding |
| `SIM103`, `SIM210`, `SIM211` | Ruff | Low | −5 | Redundant boolean branch or conditional expression |
| `C419` | Ruff | Low | −5 | Unnecessary comprehension in supported builtin |
| `DNA001` | AST | Medium | −10 | Unreachable statement in same block after `return`/`raise` |
| `DNA002` | Radon | High | −20 | Function cyclomatic complexity > 10 |
| `PY-SYNTAX` | Python | High | N/A | Invalid syntax; `health_score` is `null` |

Formula: `max(0, 100 - 5*low - 10*medium - 20*high)` after deduplicating by exact source span and `rule_id`. Maintainability Index (Radon) is informational (weight 0). Partial tool failures return `status: "partial"` with `health_score: null`.

---

## API Endpoints

| Method & Path | Purpose |
|---|---|
| `GET /api/health` | Liveness check (`{"status": "ok", "stage": "phase5"}`) |
| `POST /api/analyze` | Analyzes `{code, filename?}`; returns metrics, findings, `recommendations`, `model_status`, `live_predictions_available: false`, `predictions: []` (`422` on `InputError`; `200` with `status: "invalid"` on syntax error) |
| `POST /api/compare` | Compares `{before, after, before_filename?, after_filename?}`; returns both snapshots, signed `deltas`, qualified-name `function_comparison`, and behavioral-equivalence note |
| `GET /api/evaluation` | Returns real offline evaluation data, `models` catalog, `holdout_reused: true`, and availability flags loaded from `ml/artifacts/` |
| `GET /api/evaluation/models` | Lists all 5 allowlisted saved pipelines (`decision_tree` default, `logistic_regression`, `random_forest`, `knn`, `svm`), availability, and CV/test summaries |
| `GET /api/evaluation/examples` | Returns 6 deterministically exported sealed holdout rows (`ml/artifacts/holdout_examples.json`, CC BY 4.0) |
| `POST /api/evaluation/predict` | Runs the selected allowlisted pipeline (`model_id`, default `decision_tree`) on exact 19 numeric tabular features with adjustable `threshold` (`0.00–1.00`, default `0.50`; includes `explanation` and `reliability`; `live_validated: false`, `live_predictions_available: false`) |
| `POST /api/evaluation/explain` | Returns exact Decision Tree decision-path explanation (`available: false` with honest notice for non-tree models) |
| `POST /api/evaluation/reliability` | Returns training-distribution check, 5-model disagreement, and `±0.05` threshold sensitivity diagnostics |
| `GET /api/evaluation/reference-profile` | Returns the versioned 653-row training-only marginal reference profile |

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`.

---

## Folder Structure

```text
CODEDNA/
├── backend/
│   ├── app/
│   │   ├── analysis/       # engine.py, adapters.py, findings.py
│   │   ├── api/            # routes.py, schemas.py, compare.py
│   │   ├── ml/             # evaluation.py (read-only artifact loader)
│   │   └── main.py         # FastAPI entry point
│   └── tests/              # test_analysis.py, test_api.py, test_health.py
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/     # CodeEditor, HealthGauge, NoticeBanner, SeverityBadge, StatCard
│   │   ├── data/examples.js
│   │   ├── pages/          # AnalyzerPage, ComparePage, ModelLabPage
│   │   ├── utils/format.js
│   │   ├── App.jsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.js
├── ml/
│   ├── artifacts/          # model.joblib, models/*.joblib, eda/*, metrics.json, plots, CSVs
│   ├── data/README.md      # Reproducible dataset acquisition instructions
│   ├── notebooks/long_method.ipynb
│   ├── tests/              # test_experiment.py, test_long_method_release.py, test_models.py
│   ├── eda.py              # Training-only EDA script (7 charts + summary CSV)
│   ├── experiment_data.py
│   ├── feature_schema.json # Live schema (blocked)
│   ├── offline_schema.json # Published CSV 19-feature schema
│   ├── requirements-training.txt
│   └── train.py
├── examples/static/        # clean.py, complex.py, redundant.py, invalid.py.txt
├── docs/                   # ARCHITECTURE, DATASET_REPORT, DESIGN, PROJECT_REPORT, etc.
├── data/raw/               # Ignored raw CSV location (.gitkeep retained)
├── pyproject.toml
├── AGENTS.md
└── README.md
```

---

## Installation & Startup

See [docs/INSTALLATION_GUIDE.md](docs/INSTALLATION_GUIDE.md) for full Linux & Windows instructions and troubleshooting.

### Quick Start (Linux / macOS)

```bash
python3 -m venv .venv-phase4
source .venv-phase4/bin/activate
python -m pip install --upgrade pip
python -m pip install -e '.[dev]' matplotlib
npm --prefix frontend ci
```

Start backend and frontend in separate terminals from the repository root:

```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```bash
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

### Quick Start (Windows PowerShell)

```powershell
py -3 -m venv .venv-phase4
.\.venv-phase4\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev]" matplotlib
npm --prefix frontend ci
```

Start in two PowerShell terminals:

```powershell
.\.venv-phase4\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`**.

---

## Testing & Verification Commands

```bash
.venv-phase4/bin/python -m pytest backend/tests ml/tests -v
.venv-phase4/bin/python -m ruff check backend
npm --prefix frontend run build
```

Restore the raw dataset before running `ml/tests` or `ml.train` (see [ml/data/README.md](ml/data/README.md)).

---

## Documentation Index

- [Project Report](docs/PROJECT_REPORT.md)
- [Installation Guide (Linux & Windows)](docs/INSTALLATION_GUIDE.md)
- [5-Minute Demo Script](docs/DEMO_SCRIPT.md)
- [Viva Preparation Q&A](docs/VIVA_PREPARATION.md)
- [Test & Audit Report](docs/TEST_REPORT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Product Design](docs/DESIGN.md)
- [Dataset Provenance Report](docs/DATASET_REPORT.md)
- [Dataset Alternatives & Eligibility Audit](docs/DATASET_ALTERNATIVES.md)
- [Live Feature Validation Report (Phase 10)](docs/LIVE_FEATURE_VALIDATION.md)
- [Part C — Explainable AI & Prediction Reliability](docs/PART_C_ADVANCED_FEATURES.md)
- [Offline ML Guide](ml/README.md)

---

## Known Limitations & Future Improvements

- **Dataset count gap (unresolved):** the official Zenodo CSV contains 894 raw / 816 unique rows rather than ≥1,000 original usable records. No synthetic rows or SMOTE were used; see [docs/DATASET_ALTERNATIVES.md](docs/DATASET_ALTERNATIVES.md).
- **Live ML inference is disabled** until the authors' supplementary extraction script or row-to-source mapping is verified (or a new source-linked, human-labeled corpus is constructed).
- **No project-level split:** the released CSV omits project/file identifiers, so the evaluation split is stratified by class only and cannot measure cross-project generalization.
- **No exported feature importances** in the current `ml/artifacts/metrics.json`.
- **Single-module static analysis** only; no cross-file/repository scanning or automated code rewriting.
- **Future improvements:** inspect PeerJ supplement 1 for extraction parity, collect project-tagged datasets for GroupKFold validation, export permutation/tree feature importances, add code-splitting for the Recharts bundle (`760.99 kB`), migrate `TestClient` to `httpx2`, and add automated Playwright browser tests.

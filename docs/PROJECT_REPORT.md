# CodeDNA — Final Project Report

**Course Deliverable:** Undergraduate Machine Learning Semester Project  
**Author / Project:** CodeDNA — Python Code Health Analyzer & Refactoring Comparison Workbench  
**Repository Snapshot Date:** 2026-12-26 (Phase 11 — Part C on `ml-compliance` branch)

---

## 1. Abstract

CodeDNA is a local full-stack web application and offline machine learning study for analyzing Python source code quality and detecting Long Method code smells. The live system performs safe, non-executing static analysis using Python's `ast` module, Radon complexity/maintainability metrics, and isolated Ruff linting, returning line-level findings, rule-based refactoring suggestions, and a versioned heuristic health score (`static-v1`). Alongside the live workbench, a reproducible offline ML pipeline evaluates five classifiers — Logistic Regression, Decision Tree, Random Forest, K-Nearest Neighbors, and Support Vector Machine — against two baselines (`majority` and `loc_50`) on the verified Sandouka–Aljamaan (2023) Python Long Method dataset. Across five stratified cross-validation folds, `decision_tree` (`max_depth=6`, `min_samples_leaf=5`) achieved the highest mean F1 (`0.9070 ± 0.0277`, MCC `0.8755 ± 0.0370`), outperforming the 50-line heuristic baseline by `+0.2043` F1, and achieved `0.8916` F1 (`0.8546` MCC) on the reused 163-row holdout test set. All five fitted pipelines are persisted separately under `ml/artifacts/models/`. Because the published dataset contains 894 raw (816 unique) rows and lacks source-row links and extraction code needed to prove parity with live AST slicing, CodeDNA explicitly documents the dataset eligibility gap (`docs/DATASET_ALTERNATIVES.md`) and separates offline ML evaluation from live inference (`live_validated: false`, `live_predictions_available: false`).

---

## 2. Problem Statement & Scope

Students and developers often rely on ad hoc code reviews to spot unused imports, redundant boolean branches, unreachable statements, and overly complex functions. Traditional linters detect syntax/style defects reliably, while published ML smell detectors classify methods using aggregate metrics. CodeDNA integrates both perspectives transparently under strict engineering boundaries:

- **In scope:** Single-module Python text input and `.py` upload, safe static analysis, deterministic health scoring, side-by-side before/after comparison, reproducible offline Long Method ML training/evaluation, and an interactive React dashboard.
- **Explicitly out of scope:** Code execution/importing, database persistence, authentication, LLM APIs, Docker deployment, full-repository scanning, automatic code rewriting, and unverified live ML predictions.

### Four-Mode System Separation

| Mode | Status | Boundary |
|---|---|---|
| Live static source-code analysis | Available | Runs AST, Radon, and isolated Ruff on submitted `.py` text; returns `static-v1` heuristic score (not ML confidence). |
| Offline supervised ML evaluation | Available | Reports 5-fold CV and sealed holdout metrics loaded from `ml/artifacts/` (`scope: "offline_table_only"`). |
| Interactive classification of numerical dataset features | Available | **ML Prediction Lab** runs `ml/artifacts/model.joblib` on 6 deterministically exported holdout rows (`ml/artifacts/holdout_examples.json`, CC BY 4.0) or user-edited 19-feature numeric vectors (*“Metric-based ML classification demonstration.”*). |
| Live source-code ML inference | Unavailable | Blocked (`live_validated: false`, `live_predictions_available: false`) until extraction parity with the published CSV is established. |

---

## 3. System Architecture & Safety Design

1. **Static Analysis Engine (`backend/app/analysis/`):**
   - Zero FastAPI imports; accepts raw text only.
   - Pre-parse guards reject empty input, non-UTF-8 text, `>100 KiB`, `>5,000` physical lines, `>800` tokens per logical line, `>25,000` AST nodes, or AST depth `>100`.
   - Uses `ast.parse` and `compile(..., dont_inherit=True)` strictly for syntax/scope checks — never `eval`, `exec`, or `import`.
   - Runs Ruff via stdin subprocess with `-I`, `--isolated`, `--no-cache`, `--no-fix`, `--ignore-noqa`, fixed rule allowlist (`F401, F841, SIM103, SIM210, SIM211, C419`), no shell, and a 5-second timeout.
   - Computes per-function cyclomatic complexity (`cc_visit_ast`) and module Maintainability Index (`mi_visit(multi=True)`) via Radon.
   - Custom AST rules: `DNA001` (same-block unreachable statement after `return`/`raise`) and `DNA002` (CC > 10).
   - `static-v1` scoring: starts at `100`, deduplicates by `(start_line, start_column, end_line, end_column, rule_id)`, subtracts `5` (low), `10` (medium), `20` (high), floor `0`. Returns `null` score on syntax error (`invalid`) or tool failure (`partial`).
2. **Backend API & ML Loader (`backend/app/api/`, `backend/app/ml/`):**
   - FastAPI serves `GET /api/health`, `POST /api/analyze`, `POST /api/compare`, `GET /api/evaluation`, `GET /api/evaluation/examples`, and `POST /api/evaluation/predict` (offline tabular demonstration only, keeping `live_validated: false` and `live_predictions_available: false`).
   - Filenames are sanitized to basenames for display only and never opened on disk.
   - `backend/app/ml/evaluation.py` reads trusted local artifacts exclusively from `ml/artifacts/` and validates exact 19-feature order and strict numeric types before running `model.joblib`.
3. **Frontend Workbench (`frontend/src/`):**
   - Built with React 19, Vite 7, Tailwind CSS 4, Lucide React, and Recharts 3.
   - Dark developer-tool design system (`#0B0F19` canvas, `#131A29` surface, `#263247` border, `#22D3EE` cyan accent, Inter + JetBrains Mono).
   - Three screens: **Analyzer**, **Compare**, and **Model Lab**, plus live header health polling.

---

## 4. Dataset & Feature Engineering

- **Citation:** Sandouka, R., & Aljamaan, H. (2023). *Python code smells detection using conventional machine learning models*. PeerJ Computer Science, 9:e1370. Zenodo v1: `https://doi.org/10.5281/zenodo.7512516` (CC BY 4.0).
- **Local Verification:** 85,896 bytes, ASCII CSV with CRLF line endings; MD5 `3d5df05e8ac70983d5f6bf95b4c53eb9`; SHA-256 `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`.
- **Integrity Checks (`ml/tests/test_long_method_release.py`):**
  - 894 rows × 20 columns (19 numeric features + target `'Experince Based '` with trailing space). *(Both Zenodo v1 and `hjamaan/PythonCodeSmellsDatasets` distribute the identical 85,896-byte, 894-row CSV; the authors' follow-up 2025 IJSEKE paper likewise reports 894 Long Method samples. The reason this differs from the 2023 PeerJ text's stated 1,000 / 200 positive is undocumented and cannot be explained by deduplication of 78 rows; see [DATASET_REPORT.md](DATASET_REPORT.md).)*
  - 0 missing, nonnumeric, or nonfinite entries.
  - Line accounting identity holds on all 894 rows: `loc = scloc + single_comments + multi_comments + blanks`.
  - 209 positive (23.38%) and 685 negative (76.62%); all positive rows precede all negative rows.
- **Deduplication & Splitting (`ml/experiment_data.py`):**
  - Collapsing identical 19-feature vectors removes `78` excess rows (`894 → 816` distinct rows; `0` label conflicts).
  - Deterministic seed `42` stratified split: `163` sealed holdout rows (`121` neg / `42` pos) and `653` training rows (`486` neg / `167` pos) across 5 folds `[131, 131, 131, 130, 130]`.
  - Zero overlap between training and test CSV line IDs verified programmatically.
- **Features (`ml/offline_schema.json` v1.0.0):** 7 raw line metrics (`loc`, `lloc`, `scloc`, `comments`, `single_comments`, `multi_comments`, `blanks`) and 12 Halstead metrics (`h1`, `h2`, `n1`, `n2`, `vocabulary`, `length`, `calculated_length`, `volume`, `difficulty`, `effort`, `time`, `bugs`). Cyclomatic complexity, argument count, and nesting depth are not present in this published release.

---

## 5. Modeling Methodology & Experimental Results

All experiments run identically via `.venv-phase4/bin/python -m ml.train` (with training-only EDA via `.venv-phase4/bin/python -m ml.eda`) and are documented in [ml/notebooks/long_method.ipynb](../ml/notebooks/long_method.ipynb).

- **Training-only EDA (`ml/artifacts/eda/`):** 7 charts (`01_class_distribution.png` through `07_lloc_vs_bugs_by_class.png`) plus `training_summary.csv` and `eda_facts.json` computed strictly on the 653-row training partition. Key observations: zero missing values, heavy right-skew spanning five orders of magnitude (justifying `StandardScaler` for LR/KNN/SVM), `134` Non-smelly rows with `loc >= 50` (explaining `loc_50`'s `0.5493` CV precision), and strongest target correlations on `scloc` (`ρ = 0.7152`) and `lloc` (`ρ = 0.6908`).
- **Dataset alternatives audit:** See [DATASET_ALTERNATIVES.md](DATASET_ALTERNATIVES.md). No public, independently labeled, Radon-compatible Python Long Method dataset with ≥1,000 original usable records was found.
- **Baselines:**
  - `majority`: predicts the training fold's majority class.
  - `loc_50`: fixed threshold rule predicting positive when `loc >= 50`.
- **Learned Families (grid search on the same 5 folds; scaling inside folds where required):**
  - `logistic_regression`: `StandardScaler` + `LogisticRegression(max_iter=3000, random_state=42)` over `C ∈ {0.1, 1, 10}`, `class_weight ∈ {None, "balanced"}` (best: `C=1, class_weight="balanced"`).
  - `decision_tree`: `DecisionTreeClassifier(random_state=42)` over `max_depth ∈ {3, 6, None}`, `min_samples_leaf ∈ {2, 5}` (best: `max_depth=6, min_samples_leaf=5`).
  - `random_forest`: `RandomForestClassifier(n_estimators=100, n_jobs=1, random_state=42)` over `max_depth ∈ {6, None}`, `min_samples_leaf ∈ {1, 4}` (best: `max_depth=6, min_samples_leaf=1`).
  - `knn`: `StandardScaler` + `KNeighborsClassifier()` over `n_neighbors ∈ {3, 5, 7, 11}`, `weights ∈ {"uniform", "distance"}` (best: `n_neighbors=5, weights="distance"`).
  - `svm`: `StandardScaler` + `SVC(probability=True, random_state=42)` over `C ∈ {0.5, 1, 5, 10}`, `kernel ∈ {"rbf", "linear"}`, `class_weight ∈ {None, "balanced"}` (best: `C=1, kernel="linear", class_weight="balanced"`).
- **Selection Criterion (fixed before holdout evaluation):** highest mean validation F1, breaking ties with mean MCC, then declared search order.
- **CV Winner & Preserved Root Model:** `decision_tree` (`max_depth=6`, `min_samples_leaf=5`). All 5 fitted pipelines are stored under `ml/artifacts/models/*.joblib`.
- **Holdout reuse disclosure:** The 163-row stratified holdout split was evaluated in Phase 5 and is **reused strictly for comparison** in Phase 9 (`holdout_reused: true`).

### 5-Fold Cross-Validation Summary (Mean ± Population SD)

| Model | Accuracy | Precision | Recall | F1 | MCC |
|---|---:|---:|---:|---:|---:|
| `majority` | 0.7443 ± 0.0032 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 |
| `loc_50` | 0.7887 ± 0.0116 | 0.5493 ± 0.0161 | 0.9761 ± 0.0119 | 0.7027 ± 0.0117 | 0.6139 ± 0.0137 |
| `logistic_regression` | 0.9327 ± 0.0146 | 0.8343 ± 0.0377 | 0.9225 ± 0.0297 | 0.8755 ± 0.0250 | 0.8321 ± 0.0342 |
| **`decision_tree` (CV winner)** | **0.9526 ± 0.0139** | **0.9104 ± 0.0313** | **0.9043 ± 0.0344** | **0.9070 ± 0.0277** | **0.8755 ± 0.0370** |
| `random_forest` | 0.9510 ± 0.0091 | 0.8980 ± 0.0431 | 0.9162 ± 0.0349 | 0.9056 ± 0.0163 | 0.8739 ± 0.0224 |
| `knn` | 0.9143 ± 0.0194 | 0.8862 ± 0.0753 | 0.7729 ± 0.0601 | 0.8222 ± 0.0381 | 0.7721 ± 0.0527 |
| `svm` | 0.9357 ± 0.0177 | 0.8198 ± 0.0452 | 0.9642 ± 0.0115 | 0.8855 ± 0.0283 | 0.8473 ± 0.0371 |

### Reused Held-Out Test Results (`n = 163`)

| Model | Accuracy | Precision | Recall | F1 | MCC | TN | FP | FN | TP |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `majority` | 0.7423 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 121 | 0 | 42 | 0 |
| `loc_50` | 0.7914 | 0.5556 | 0.9524 | 0.7018 | 0.6059 | 89 | 32 | 2 | 40 |
| `logistic_regression` | 0.9448 | 0.8367 | 0.9762 | 0.9011 | 0.8680 | 113 | 8 | 1 | 41 |
| **`decision_tree` (selected by CV)** | **0.9448** | **0.9024** | **0.8810** | **0.8916** | **0.8546** | **117** | **4** | **5** | **37** |
| `random_forest` | 0.9632 | 0.9286 | 0.9286 | 0.9286 | 0.9038 | 118 | 3 | 3 | 39 |
| `knn` | 0.9264 | 0.8571 | 0.8571 | 0.8571 | 0.8076 | 115 | 6 | 6 | 36 |
| `svm` | 0.9448 | 0.8235 | 1.0000 | 0.9032 | 0.8731 | 112 | 9 | 0 | 42 |

**Interpretation:** All five learned models substantially outperform the `loc >= 50` rule on precision, F1, and MCC, reducing false positives from `32` down to `3–9`. `svm` achieves the highest CV recall (`0.9642 ± 0.0115`) and catches every positive on the reused holdout (`FN = 0`), while `knn` trails on recall (`0.7729 ± 0.0601` CV) due to distance dilution across 19 correlated, skewed metrics. Although `random_forest` scored highest on the single reused holdout split, `decision_tree` remains legitimately selected by the pre-registered CV criterion and is preserved as `ml/artifacts/model.joblib` (verified by exact holdout replay alongside all 4 sibling pipelines).

---

## 6. Verification & QA Summary

- **Automated tests (Phase 11):** `93 passed, 0 failed, 0 skipped, 1 warning` (`2.71s`; includes 81 Phase 10 tests + 12 new Part C explainability/reliability/integration tests).
- **Static lint (Phase 11):** `ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests` reports `All checks passed!`.
- **Frontend build (Phase 11):** `npm --prefix frontend run build` succeeds cleanly (`2305` modules, `4.10s`; `index-BU-iClYm.js` `837.67 kB`, `index-DX9ra4FO.css` `40.79 kB`). Existing monochromatic design system preserved; `ExplainabilityPanel.jsx` and `ReliabilityPanel.jsx` integrated into `PredictionLab.jsx`.
- **Part C advanced features:** Documented in [PART_C_ADVANCED_FEATURES.md](PART_C_ADVANCED_FEATURES.md). Exact Decision Tree path fidelity = `100%` (`163/163` leaves & paths, `815/815` threshold checks, max prob err `3.33e-7`); descriptive reliability evaluation on reused holdout shows directionally higher errors in flagged groups (`models_mixed`: `6/16 = 37.5%` vs `3/147 = 2.04%`; `outside_1_5x_iqr`: `5/44 = 11.36%` vs `4/119 = 3.36%`; `outside_training_range`: `2/2 = 100%`), with small subgroups explicitly marked inconclusive.
- **Live feature audit:** Documented in [LIVE_FEATURE_VALIDATION.md](LIVE_FEATURE_VALIDATION.md). Mathematical identities match all 894 CSV rows, but missing source-row provenance keeps `live_validated: false` and `live_predictions_available: false`.
- **Live HTTP verification:** static analysis/compare/evaluation routes verified via Vite proxy (`127.0.0.1:5173/api/*` → `8000`); `GET /api/evaluation/examples` and `POST /api/evaluation/predict` verified across all 6 holdout rows (including the real false negative at CSV line `19`) and `bool` rejection (`422`) on port `8011`.
- **Manual visual QA:** Firefox checklist documented in [TEST_REPORT.md](TEST_REPORT.md) and left unchecked pending user browser verification. Automated headless browser tests were not run because Chromium/Playwright are not installed.

---

## 7. Limitations & Future Work

1. **Unverified live feature parity:** Author repositories (`hjamaan/PythonCodeSmellsDatasets`, `hjamaan/IJSEKE-PythonCodeSmellDetection`) contain only raw CSVs and downstream ML notebooks, without the original Radon extraction script or source-row links. Live predictions remain disabled.
2. **Project leakage risk:** Without project/file IDs in the CSV, related functions from the same library (NumPy, Django, Matplotlib, SciPy) may appear in both training and holdout splits.
3. **Distribution mismatch:** Published dataset class prevalence (23.38% positive) reflects research sampling rather than typical production codebases.
4. **Future work:** Build a source-linked, project-tagged dataset with versioned AST/Radon extraction; evaluate with `GroupKFold`; calibrate probabilities (Brier score / reliability diagrams); add Playwright E2E browser checks and Vite code-splitting for Recharts.

---

## 8. Conclusion

CodeDNA delivers a transparent, testable Python code health workbench alongside a reproducible offline Long Method ML study across five algorithms (`logistic_regression`, `decision_tree`, `random_forest`, `knn`, `svm`), multi-model inference and adjustable classification thresholds (Part B), exact Decision Tree decision-path explainability (`100%` fidelity across `163 × 5 = 815` checks), and three separate prediction reliability diagnostics (Part C). All `93` automated tests, Ruff lint checks, and the Vite production build pass. Known academic constraints—specifically the `894`-row published dataset count vs. `1,000` minimum requirement, missing project/file IDs, reused holdout split, unverified live feature-extraction parity, and pending manual browser verification—are explicitly documented rather than concealed.

---

## 9. References

1. Sandouka, R., & Aljamaan, H. (2023). *Python code smells detection using conventional machine learning models*. PeerJ Computer Science, 9:e1370. [doi:10.7717/peerj-cs.1370](https://doi.org/10.7717/peerj-cs.1370)
2. Sandouka, R., & Aljamaan, H. (2023). *Python Code Smells Datasets* (Version v1) [Data set]. Zenodo. [doi:10.5281/zenodo.7512516](https://zenodo.org/records/7512516) (CC BY 4.0)
3. Pedregosa, F., et al. (2011). *Scikit-learn: Machine Learning in Python*. Journal of Machine Learning Research, 12, 2825–2830.
4. Radon (`6.0.1`) & Ruff (`0.17.8`) official documentation for Python static metrics and linting.

---

## 10. AI Acknowledgment

> **[ACTION REQUIRED — REVIEW & PERSONALIZE BEFORE SUBMISSION]**  
> AI-assisted coding agents were used during development of this repository to help scaffold code, write unit/integration tests, debug issues, and draft documentation. Every reported metric, test result, artifact, and compliance disclosure was verified against actual local execution outputs. Replace or expand this statement to match your course policy and exact team workflow.

---

## 11. Group Member Contributions

> **[ACTION REQUIRED — FILL REAL DETAILS BEFORE SUBMISSION]** *(No names, registration numbers, or percentages have been fabricated.)*
>
> | Member Name | Registration Number | Role / Responsibilities | Verified Contribution % |
> |---|---|---|---:|
> | `[MEMBER 1 NAME]` | `[REG NO.]` | `[e.g., ML pipeline, EDA, evaluation]` | `[__%]` |
> | `[MEMBER 2 NAME]` | `[REG NO.]` | `[e.g., Backend API, static analysis, Part B]` | `[__%]` |
> | `[MEMBER 3 NAME]` | `[REG NO.]` | `[e.g., Frontend UI, Part C integration, docs]` | `[__%]` |
>
> **Course / Section:** `[AIC354 — SECTION]`  
> **Instructor:** `[INSTRUCTOR NAME]`  
> **Submission Date:** `[YYYY-MM-DD]`

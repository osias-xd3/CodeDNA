# CodeDNA — Final AIC354 Compliance Audit

**Audit Date:** 2026-12-26  
**Branch / Checkpoint Audited:** `ml-compliance` (`3247631`)  
**Note on Rubric Source:** No standalone AIC354 instructor rubric PDF/DOCX is stored inside the repository; this matrix evaluates every requirement supplied in the project prompts across Phases 9–12 against actual repository evidence.

---

## Status Legend

- **Fully satisfied:** Complete implementation and verified evidence in repository.
- **Partially satisfied:** Implemented and verified with documented scope caveats.
- **Not satisfied:** Mandatory requirement currently unmet; requires instructor exception or new data.
- **Pending manual verification:** Automated checks pass; human action/browser inspection still required.
- **Requires instructor approval:** External decision, metadata, or exception needed from user/instructor.

---

## Part A — Core Machine Learning & Engineering

| ID | Requirement Summary | Evidence / Artifacts | Verification Method | Status | Remaining Action |
|---|---|---|---|---|---|
| A1 | Public, independently labeled dataset ≥ 1,000 original usable records | Zenodo `10.5281/zenodo.7512516` (`894` raw / `816` unique rows); [DATASET_ALTERNATIVES.md](DATASET_ALTERNATIVES.md) | SHA-256 check, row count, external dataset search | **Not satisfied** | **Requires instructor approval** for exception on 894-row published Zenodo release (or collect a new ≥ 1,000-row human-labeled corpus) |
| A2 | Dataset provenance, preprocessing & duplicate handling | [DATASET_REPORT.md](DATASET_REPORT.md), `ml/experiment_data.py`, `ml/tests/test_long_method_release.py` | SHA-256/MD5 match, 0 label conflicts, 78 duplicates removed before split | **Fully satisfied** | None |
| A3 | Meaningful EDA (≥ 6 charts, training-only, written interpretations) | `ml/eda.py`, 7 PNGs + `training_summary.csv` under `ml/artifacts/eda/`, embedded in `ml/notebooks/long_method.ipynb` | Visual file check, `test_models.py`, notebook inspection | **Fully satisfied** | None |
| A4 | Five ML algorithms + baselines with leakage-free scaling | `ml/train.py` (`logistic_regression`, `decision_tree`, `random_forest`, `knn`, `svm` + `majority`, `loc_50`) | `StandardScaler` inside CV fold pipelines, code & test audit | **Fully satisfied** | None |
| A5 | Reproducible training, CV tuning & evaluation metrics | `ml/artifacts/metrics.json`, `comparison.csv`, `comparison.png`, `confusion_matrices.png`, `cv_folds.png` | Exact replay of all 5 pipelines vs `metrics.json` | **Fully satisfied** | None |
| A6 | Holdout discipline & reuse disclosure | `model_metadata.json` (`holdout_reused: true`), `metrics.json`, `decision_tree` kept as CV winner | Automated assertions in `test_models.py` | **Partially satisfied** | 163-row split was reused from Phase 5 (comparison only, never tuned); no project/file IDs for `GroupKFold` |
| A7 | Saved fitted model artifacts (all 5 + backward-compat root) | `ml/artifacts/models/*.joblib` (5 files) + `ml/artifacts/model.joblib` | Exact holdout replay + `test_root_model_matches_saved_decision_tree` | **Fully satisfied** | None |
| A8 | Executed Jupyter Notebook with outputs & zero errors | `ml/notebooks/long_method.ipynb` (`37` cells, `14` code cells, `13` PNGs, `0` errors) | JSON structural check + in-process `.venv-phase4` execution | **Partially satisfied** | Executed in-process (honestly disclosed) because `jupyter`/`nbconvert`/`ipykernel` are not installed in `.venv-phase4` |
| A9 | Functional React + FastAPI application (Analyzer, Compare, Model Lab) | `backend/app/`, `frontend/src/`, `93/93` pytest, Ruff clean, Vite build passing | Automated API/unit tests + Vite build | **Pending manual verification** | Complete manual Firefox desktop & mobile QA checklist in [FINAL_VERIFICATION_REPORT.md](FINAL_VERIFICATION_REPORT.md) |

---

## Part B — Multi-Model Inference, Threshold Controls & Live Integration

| ID | Requirement Summary | Evidence / Artifacts | Verification Method | Status | Remaining Action |
|---|---|---|---|---|---|
| B1 | Live feature-extraction compatibility audit & deterministic fixtures | `backend/app/analysis/features.py`, [LIVE_FEATURE_VALIDATION.md](LIVE_FEATURE_VALIDATION.md), `backend/tests/test_feature_extraction.py` | 894-row Radon identity audit + `11/11` fixture tests | **Partially satisfied** | All 19 features are *Partially verified*; missing source-row provenance keeps live predictions disabled (`live_validated: false`) |
| B2 | Multi-model inference across all 5 saved pipelines | `backend/app/ml/evaluation.py`, `GET /api/evaluation/models`, `POST /api/evaluation/predict` | `test_part_b.py` + live 5×5 matrix replay | **Fully satisfied** | None |
| B3 | Model selection UI wired to actual backend inference | `PredictionLab.jsx`, `AnalyzerPage.jsx`, `ModelLabPage.jsx` | Client contract check + Vite build | **Pending manual verification** | Manual Firefox check of dropdowns and disabled states |
| B4 | Adjustable classification threshold (`0.00–1.00`, default `0.50`, `>=` rule) | `validate_threshold()`, `POST /api/evaluation/predict`, `POST /api/analyze`, threshold slider in UI | Exact boundary & invariance tests (`0.00, 0.25, 0.50, 0.75, 1.00`) | **Fully satisfied** | Manual browser slider feel check pending |
| B5 | Strict input validation, safety & backward compatibility | Pydantic `StrictFloat | StrictInt`, allowlist, path containment, `422`/`503` handling | `test_api.py`, `test_part_b.py` | **Fully satisfied** | None |

---

## Part C — Two Advanced ML Features & Usefulness Evaluation

| ID | Requirement Summary | Evidence / Artifacts | Verification Method | Status | Remaining Action |
|---|---|---|---|---|---|
| C1 | Exact Decision Tree explainability (path, leaf, splits, global vs. local) | `backend/app/ml/explain.py`, `POST /api/evaluation/explain`, `ExplainabilityPanel.jsx` | `test_part_c.py` + `163 × 5 = 815` fidelity checks (`100%` match, max err `3.33e-7`) | **Fully satisfied** | Manual Firefox inspection pending |
| C2 | Honest handling of non-tree models (separate DT reference lookup) | `explain_offline_metrics()`, `ExplainabilityPanel.jsx` | Verified `available: false` for LR/RF/KNN/SVM | **Fully satisfied** | None |
| C3 | Prediction reliability diagnostics (3 separate signals, no fake composite score) | `backend/app/ml/reliability.py`, `training_reference_profile.json`, `POST /api/evaluation/reliability`, `GET /api/evaluation/reference-profile`, `ReliabilityPanel.jsx` | Unit tests (OOR, IQR, constant, zero-IQR, NaN, mixed/partial, sensitivity) | **Fully satisfied** | None |
| C4 | Reproducible evaluation of both advanced features | `ml/advanced_eval.py`, 3 JSONs, `reliability_comparison.csv`, 3 PNGs under `ml/artifacts/advanced_features/`, [PART_C_ADVANCED_FEATURES.md](PART_C_ADVANCED_FEATURES.md) | Re-executed cleanly; small subgroups (`n=2`, `n=16`) & empty `near_threshold_0_05` reported honestly | **Fully satisfied** | None |

---

## Submission & Administrative Requirements

| ID | Requirement Summary | Evidence / Artifacts | Status | Remaining Action |
|---|---|---|---|---|
| S1 | Final project report with citations & disclosures | [PROJECT_REPORT.md](PROJECT_REPORT.md) | **Partially satisfied** | Fill student names, registration numbers, instructor details & contribution table |
| S2 | AI acknowledgment statement | [PROJECT_REPORT.md](PROJECT_REPORT.md) (placeholder/draft included) | **Requires instructor approval** | Review & personalize to accurately reflect team AI tool usage |
| S3 | Group member contributions | [PROJECT_REPORT.md](PROJECT_REPORT.md) (placeholders only — no fabricated names) | **Pending manual verification** | Enter real names, IDs, and contributions |
| S4 | Viva preparation kit & 5-minute demo script | [VIVA_PREPARATION.md](VIVA_PREPARATION.md), [DEMO_SCRIPT.md](DEMO_SCRIPT.md) | **Fully satisfied** | Practice live walkthrough before viva |
| S5 | Clean submission ZIP with required naming convention | [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md) + provisional ZIP verified | **Partially satisfied** | Rename provisional ZIP with official registration number/format required by instructor |
| S6 | No secrets, caches, `node_modules`, or venvs in repo/archive | `git grep` + ZIP manifest audit | **Fully satisfied** | None |

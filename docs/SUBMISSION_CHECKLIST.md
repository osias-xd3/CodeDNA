# CodeDNA — Submission Packaging & Checklist (Phase 12)

**Provisional Archive Name:** `CodeDNA_AIC354_Submission_PROVISIONAL.zip` *(rename using your instructor's exact required format, e.g., `<REG_NO>_<GROUP_NAME>_CodeDNA.zip` — registration numbers are not stored in this repository).*

---

## 1. Included Required Files & Directories

- `README.md`, `AGENTS.md`, `pyproject.toml`, `.gitignore`
- `backend/app/` (`analysis/`, `api/`, `ml/`, `main.py`)
- `backend/tests/` (`test_analysis.py`, `test_api.py`, `test_feature_extraction.py`, `test_health.py`, `test_part_b.py`, `test_part_c.py`)
- `frontend/src/`, `frontend/index.html`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.js`
- `ml/*.py`, `ml/README.md`, `ml/requirements-training.txt`, `ml/feature_schema.json`, `ml/offline_schema.json`, `ml/data/README.md`
- `ml/notebooks/long_method.ipynb` (37 cells, 14 code cells executed, 13 embedded PNGs)
- `ml/tests/` (`test_experiment.py`, `test_long_method_release.py`, `test_models.py`)
- `ml/artifacts/` (root `model.joblib`, `models/*.joblib` [5 files], `eda/*`, `advanced_features/*`, `metrics.json`, `model_metadata.json`, `holdout_examples.json`, `comparison.*`, `confusion_matrix*.png`, `cv_folds.png`, `baseline_cv.*`)
- `examples/static/` (`clean.py`, `complex.py`, `redundant.py`, `invalid.py.txt`)
- `docs/` (all reports, audits, viva kit, demo script, installation guide, checklist)
- `data/raw/Python_LongMethodSmell_Dataset.csv` *(CC BY 4.0 — include **only** with full attribution to Sandouka & Aljamaan, 2023, Zenodo `10.5281/zenodo.7512516`; or keep `ml/data/README.md` acquisition instructions if your instructor prefers no raw CSV inside the ZIP).*

## 2. Excluded Paths (Must Never Be in Submission ZIP)

- `.git/`
- `node_modules/` and `frontend/node_modules/`
- `.venv*` (`.venv-phase4`, etc.)
- `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `*.pyc`, `*.egg-info/`
- `frontend/dist/` *(rebuildable via `npm --prefix frontend run build`)*
- Local `.env*`, secrets, IDE caches, temporary files

## 3. Manual Actions Required Before Final Submission

- [ ] **Dataset count exception:** Request instructor confirmation/exception regarding `894` raw / `816` unique rows vs. the 1,000-record minimum (see [DATASET_ALTERNATIVES.md](DATASET_ALTERNATIVES.md)).
- [ ] **Group member details:** Replace placeholders in [PROJECT_REPORT.md](PROJECT_REPORT.md) with real student names, registration numbers, instructor details, and contribution percentages.
- [ ] **AI acknowledgment:** Review and finalize the AI acknowledgment statement in [PROJECT_REPORT.md](PROJECT_REPORT.md).
- [ ] **Manual Firefox QA:** Complete every unchecked box in [FINAL_VERIFICATION_REPORT.md](FINAL_VERIFICATION_REPORT.md) and capture real screenshots if required by the instructor.
- [ ] **Rename archive:** Rename the provisional ZIP outside the repo to match the exact course naming convention.
- [ ] **Optional notebook re-run in Jupyter:** If your instructor requires native `nbconvert` execution metadata, install `ipykernel` + `nbconvert` and re-execute `ml/notebooks/long_method.ipynb`.
- [ ] **Git merge & push:** Review the recommended commands in the Phase 12 report before merging `ml-compliance` into `main` or pushing to GitHub.

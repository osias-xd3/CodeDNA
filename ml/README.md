# Offline Long Method experiment

The versioned offline schema uses all 19 published CSV measurements. The Phase 2 schema still records that extraction from live source is unverified. Keep the serialized classifier in the offline experiment. The dataset audit documents the sample provenance, label meaning and source-link limitations. [Dataset report](../docs/DATASET_REPORT.md)

## Reproduce the experiment

From the project root, restore the official file if needed using [the data instructions](data/README.md). Use CPython 3.12 and the pinned training dependencies in a fresh environment.

```bash
python3.12 -m venv .venv-ml
source .venv-ml/bin/activate
python -m pip install -r ml/requirements-training.txt
python -m unittest discover -s ml/tests -v
python -m ml.train
python -m ipykernel install --prefix "$VIRTUAL_ENV" --name codedna-ml
jupyter nbconvert --execute --to notebook --inplace --ExecutePreprocessor.kernel_name=codedna-ml ml/notebooks/long_method.ipynb
```

Both entry points run the same deterministic experiment. The fitted joblib file requires trusted local output and the recorded dependency versions. See [the notebook](notebooks/long_method.ipynb) for the data exploration and validation procedure.

## Reading the artifacts

The CSV hash and literal header are verified before deduplication. Identical labeled vectors count once. Conflicting labels stop the run. The seed-42 split reserves 163 of 816 distinct examples and assigns the remaining 653 to five stratified validation folds. Metadata stores CSV line numbers to replay both partitions. Project identity is unavailable, so this design cannot measure transfer to an unseen project.

Mean positive-class validation F1 determines the winning configuration within each family and the winning learned family. MCC breaks ties, followed by declared search order. Every comparison uses the same folds and zero for undefined metrics. Validation summaries include per-fold confusion matrices, mean scores, and population standard deviations. The training script fixes the 50-physical-line baseline before validation and reads the original published labels for scoring.

On successful training, `ml/artifacts/` contains the selected fitted pipeline in `model.joblib`, metrics and search results, split and version metadata, the offline input schema, a comparison CSV, a comparison plot and the selected model's test confusion matrix. A run missing training dependencies records the completed baseline CV results, explicitly unavailable model status and a null test result. It exits with an error before any test evaluation.

## Current workspace run (Phase 9 — `ml-compliance` branch)

All 9 ML tests (`ml/tests/test_experiment.py`, `ml/tests/test_long_method_release.py`, `ml/tests/test_models.py`) pass. Training-only EDA runs via `.venv-phase4/bin/python -m ml.eda` and writes 7 charts plus `training_summary.csv` and `eda_facts.json` under `ml/artifacts/eda/`.

`.venv-phase4/bin/python -m ml.train` runs in `.venv-phase4` (CPython `3.14.10`, `scikit-learn 1.10.0`, `numpy 2.5.5`, `scipy 1.18.1`, `pandas 3.1.2`, `joblib 1.6.0`, `matplotlib 3.11.2`, `threadpoolctl 3.8.0`) and evaluates **5 learned pipelines** (`logistic_regression`, `decision_tree`, `random_forest`, `knn`, `svm`) plus **2 non-ML baselines** (`majority`, `loc_50`). All 5 fitted pipelines (including `StandardScaler` inside training folds for LR, KNN, and SVM) are persisted separately under `ml/artifacts/models/*.joblib`.

- **CV winner & preserved root `model.joblib`:** `decision_tree` (`max_depth=6`, `min_samples_leaf=5`; CV F1 `0.9070 ± 0.0277`, MCC `0.8755 ± 0.0370`; reused holdout F1 `0.8916`, MCC `0.8546`).
- **Additional plots generated:** `ml/artifacts/confusion_matrices.png` (5-model grid) and `ml/artifacts/cv_folds.png` (per-fold CV F1 stability).
- **Holdout reuse disclosure:** `holdout_reused: true` — the 163-row stratified holdout split was evaluated in Phase 5 and is reused strictly for comparison in Phase 9, never for tuning or model selection.
- **Dataset eligibility gap:** See [docs/DATASET_ALTERNATIVES.md](../docs/DATASET_ALTERNATIVES.md). No public, independently labeled, Radon-compatible Python Long Method dataset with ≥1,000 original usable rows was found; the existing 894-row / 816-unique Zenodo CSV is preserved unchanged.
- **Live inference status:** `live_validated: false`, `live_predictions_available: false` (see [docs/LIVE_FEATURE_VALIDATION.md](../docs/LIVE_FEATURE_VALIDATION.md) for the Phase 10 19-feature compatibility audit and experimental Radon `6.0.1` extractor in `backend/app/analysis/features.py`).
- **Multi-model inference & threshold controls (Phase 10):** `backend/app/ml/evaluation.py` loads all 5 allowlisted pipelines (`decision_tree` default, `logistic_regression`, `random_forest`, `knn`, `svm`) from `ml/artifacts/models/` with mtime/size caching, checks `pipeline.classes_` for positive-class probability, and applies an adjustable classification threshold (`0.00–1.00`, default `0.50`; `prob_pos >= threshold` → Long Method).
- **Part C Explainability & Reliability (Phase 11):** `.venv-phase4/bin/python -m ml.advanced_eval` builds the training-only reference profile (`training_reference_profile.json`, `n=653`), audits exact Decision Tree path fidelity (`100%` across `163 × 5 = 815` checks), and records descriptive reliability subgroup comparisons + 3 charts under `ml/artifacts/advanced_features/` (see [docs/PART_C_ADVANCED_FEATURES.md](../docs/PART_C_ADVANCED_FEATURES.md)).

`ml/notebooks/long_method.ipynb` contains 35 cells (13 executed code cells, 10 embedded PNGs, 0 error outputs) covering training-only EDA, descriptive statistics, preprocessing rationale, all 5 models + 2 baselines, exact `.joblib` replay verification, and compliance disclosures. All code cells were executed sequentially in-process with `.venv-phase4/bin/python` (because `jupyter`/`nbconvert`/`ipykernel` are not installed in `.venv-phase4`), and cell 1 includes an `IPython.display` fallback for interactive Jupyter runs.

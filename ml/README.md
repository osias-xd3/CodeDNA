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

## Current workspace run

All five release and experiment checks passed. `matplotlib 3.11.2` was installed in `.venv-phase4` (CPython `3.14.10`, `scikit-learn 1.10.0`, `numpy 2.5.5`, `scipy 1.18.1`, `pandas 3.1.2`, `joblib 1.6.0`), and `.venv-phase4/bin/python -m ml.train` completed cleanly, producing `model.joblib`, `metrics.json`, `model_metadata.json`, `comparison.csv`, `comparison.png`, and `confusion_matrix.png` in `ml/artifacts/`. Selected model by pre-registered 5-fold CV mean F1 (then MCC): `decision_tree` (`max_depth=6`, `min_samples_leaf=5`; CV F1 `0.9070`, MCC `0.8755`; holdout F1 `0.8916`, MCC `0.8546`). `live_validated` remains `false` because source-extraction parity is unverified.

`ml/notebooks/long_method.ipynb` outputs were populated from the verified `.venv-phase4` run (cells 1–3 executed in-process; cells 4–5 populated from the saved `ml/artifacts/` outputs and PNG images because `jupyter`/`nbconvert` are not installed in `.venv-phase4`).

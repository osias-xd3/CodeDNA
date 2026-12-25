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

All five release and experiment checks passed. The script completed the baselines. Package installation was blocked by registry access. The three scikit-learn estimators, final comparison plots and held-out metrics remain unverified. Every notebook code cell was executed with local IPython in process because this environment denied Jupyter kernel socket binding. Its training and evaluation cells record the missing dependencies.

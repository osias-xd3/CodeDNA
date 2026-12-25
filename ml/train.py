"""Train offline Long Method models: python -m ml.train (from the project root)."""
import csv
import json
import platform
import statistics
from collections import Counter
from importlib.metadata import version
from importlib.util import find_spec

from ml.experiment_data import FEATURES, ML, OFFLINE, RELEASE, SEED, load_data, partitions, scores

OUT = ML / "artifacts"
METRICS = ("accuracy", "precision", "recall", "f1", "mcc")
MODEL_VERSION = "1.0.0"


def summarize(folds):
    return {"folds": folds,
            "mean": {k: statistics.mean(s[k] for s in folds) for k in METRICS},
            "sd": {k: statistics.pstdev(s[k] for s in folds) for k in METRICS}}


def baseline_scores(rows, train, valid):
    majority = Counter(rows[i][1] for i in train).most_common(1)[0][0]
    truth = [rows[i][1] for i in valid]
    return {"majority": scores(truth, [majority] * len(valid)),
            "loc_50": scores(truth, [int(rows[i][0][FEATURES.index("loc")] >= 50) for i in valid])}


def training_splits(folds):
    for n, valid in enumerate(folds):
        yield [i for j, fold in enumerate(folds) if j != n for i in fold], valid


def baseline_cv(rows, folds):
    per_fold = [baseline_scores(rows, train, valid) for train, valid in training_splits(folds)]
    return {name: summarize([fold[name] for fold in per_fold]) for name in per_fold[0]}


def ranking(summary):
    return summary["mean"]["f1"], summary["mean"]["mcc"]


def save_baseline_comparison(summaries):
    """Plot the two training-only reference scores, also when sklearn is unavailable."""
    OUT.mkdir(parents=True, exist_ok=True)
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 192">',
             '<title>Long Method baseline validation scores</title>',
             '<rect width="600" height="192" fill="white"/>',
             '<g font-family="sans-serif" font-size="14" fill="#162535">',
             '<text x="15" y="25">Training baselines · mean of five validation folds</text>']
    labels = {"majority": "Majority class", "loc_50": "LOC ≥ 50"}
    with (OUT / "baseline_cv.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["baseline", *METRICS])
        for index, (name, summary) in enumerate(summaries.items()):
            avg = summary["mean"]
            writer.writerow([name, *[avg[k] for k in METRICS]])
            for offset, metric in enumerate(("f1", "mcc")):
                y = 45 + (2 * index + offset) * 34
                score = avg[metric]
                parts.extend([
                    f'<text x="15" y="{y + 15}">{labels[name]} · {metric.upper()}</text>',
                    f'<rect x="175" y="{y}" width="330" height="18" fill="#e4e8eb"/>',
                    f'<rect x="175" y="{y}" width="{330 * max(0, score):.2f}" height="18" fill="#287893"/>',
                    f'<text x="520" y="{y + 15}">{score:.3f}</text>',
                ])
    (OUT / "baseline_cv.svg").write_text("\n".join([*parts, "</g></svg>"]))


def candidate_grids():
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler
    from sklearn.tree import DecisionTreeClassifier

    return {
        "logistic_regression": (
            Pipeline([("scale", StandardScaler()),
                      ("model", LogisticRegression(max_iter=3000, random_state=SEED))]),
            {"model__C": [0.1, 1, 10], "model__class_weight": [None, "balanced"]}),
        "decision_tree": (
            Pipeline([("model", DecisionTreeClassifier(random_state=SEED))]),
            {"model__max_depth": [3, 6, None], "model__min_samples_leaf": [2, 5]}),
        "random_forest": (
            Pipeline([("model", RandomForestClassifier(n_estimators=100, n_jobs=1,
                                                       random_state=SEED))]),
            {"model__max_depth": [6, None], "model__min_samples_leaf": [1, 4]}),
    }


def fit_candidates(rows, folds):
    import pandas as pd
    from sklearn.base import clone
    from sklearn.model_selection import ParameterGrid

    train_ids = [i for fold in folds for i in fold]
    X = pd.DataFrame([rows[i][0] for i in train_ids], index=train_ids, columns=FEATURES)
    y = pd.Series([rows[i][1] for i in train_ids], index=train_ids)
    searches, models, best = {}, {}, {}
    for name, (pipeline, grid) in candidate_grids().items():
        trials = []
        for params in ParameterGrid(grid):
            validation = []
            for train, valid in training_splits(folds):
                estimator = clone(pipeline).set_params(**params).fit(X.loc[train], y.loc[train])
                validation.append(scores(y.loc[valid], estimator.predict(X.loc[valid]).tolist()))
            trials.append({"params": params, "cv": summarize(validation)})
        searches[name] = trials
        best[name] = max(trials, key=lambda run: ranking(run["cv"]))
        models[name] = clone(pipeline).set_params(**best[name]["params"]).fit(X, y)
    winner = max(best, key=lambda name: ranking(best[name]["cv"]))
    return winner, best, searches, models


def evaluate(rows, train_ids, holdout, models):
    import pandas as pd

    X = pd.DataFrame([rows[i][0] for i in holdout], columns=FEATURES)
    y = [rows[i][1] for i in holdout]
    results = baseline_scores(rows, train_ids, holdout)
    results.update({name: scores(y, model.predict(X).tolist()) for name, model in models.items()})
    return results


def save_results(out, model, metadata, metrics):
    import joblib
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    out.mkdir(parents=True, exist_ok=True)
    names = list(metrics["test"])
    with (out / "comparison.csv").open("w", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["candidate", "cv_f1", "cv_mcc", *METRICS])
        for name in names:
            avg = metrics["cv"][name]["mean"]
            writer.writerow([name, avg["f1"], avg["mcc"], *[metrics["test"][name][k] for k in METRICS]])
    fig, axes = plt.subplots(1, 2, figsize=(12, 5), layout="constrained")
    for ax, metric in zip(axes, ("f1", "mcc")):
        positions = range(len(names))
        ax.barh([i - .18 for i in positions], [metrics["cv"][n]["mean"][metric] for n in names],
                height=.35, label="Training CV mean")
        ax.barh([i + .18 for i in positions], [metrics["test"][n][metric] for n in names],
                height=.35, label="Held-out test")
        ax.set(yticks=list(positions), yticklabels=names, xlabel=metric.upper())
        ax.legend()
    fig.savefig(out / "comparison.png", dpi=140)
    plt.close(fig)
    winner = metadata["selected"]
    matrix = metrics["test"][winner]["confusion_matrix"]
    fig, ax = plt.subplots(figsize=(4, 4), layout="constrained")
    ax.imshow(matrix, cmap="Blues")
    for i in range(2):
        for j in range(2):
            ax.text(j, i, str(matrix[i][j]), ha="center", va="center",
                    color="white" if matrix[i][j] > max(map(max, matrix)) / 2 else "black")
    ax.set(xticks=[0, 1], yticks=[0, 1], xlabel="Predicted", ylabel="Actual", title=winner)
    fig.savefig(out / "confusion_matrix.png", dpi=140)
    plt.close(fig)
    for file, obj in [("metrics", metrics), ("model_metadata", metadata), ("feature_schema", OFFLINE)]:
        (out / f"{file}.json").write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")
    joblib.dump(model, out / "model.joblib", compress=3)


def run():
    rows, removed = load_data()
    folds, holdout = partitions(rows)
    train_ids = [i for fold in folds for i in fold]
    cv = baseline_cv(rows, folds)
    save_baseline_comparison(cv)
    print(f"{len(rows)} unique records, {removed} excess records removed.")
    for name, summary in cv.items():
        print(name, "training CV", summary["mean"])
    metadata = {
        "model_version": MODEL_VERSION, "scope": "offline_table_only", "live_validated": False,
        "phase2_schema": RELEASE, "offline_schema": OFFLINE, "seed": SEED,
        "removed_duplicates": removed,
        "selection": "Maximum mean validation F1, then MCC, then first in declared search order",
        "split": "Stratified by class. Release has no project/file identifiers.",
        "train_validation_folds_csv_line_numbers": folds, "test_csv_line_numbers": holdout,
        "python": platform.python_version(),
    }
    packages = {"scikit-learn": "sklearn", "numpy": "numpy", "scipy": "scipy", "pandas": "pandas",
                "joblib": "joblib", "matplotlib": "matplotlib", "threadpoolctl": "threadpoolctl"}
    missing = [name for name, module in packages.items() if find_spec(module) is None]
    if missing:
        message = "Training unavailable. Missing packages: " + ", ".join(missing)
        # Preserve completed runs if a later invocation lacks dependencies.
        if not (OUT / "model.joblib").exists():
            OUT.mkdir(parents=True, exist_ok=True)
            partial = {"status": "baseline_cv_only", "positive_label": 1, "cv": cv, "test": None}
            for filename, data in [("metrics", partial), ("feature_schema", OFFLINE),
                                   ("model_metadata", dict(metadata, status="unavailable",
                                                           selected=None, reason=message))]:
                (OUT / f"{filename}.json").write_text(json.dumps(data, indent=2) + "\n")
        raise RuntimeError(message)
    winner, best, searches, models = fit_candidates(rows, folds)
    cv.update({name: trial["cv"] for name, trial in best.items()})
    test = evaluate(rows, train_ids, holdout, models)
    metadata.update(status="trained", selected=winner, selected_parameters=best[winner]["params"],
                    versions={name: version(name) for name in packages})
    metrics = {"positive_label": 1, "cv": cv, "search": searches, "test": test,
               "confusion_matrix_order": [0, 1]}
    save_results(OUT, models[winner], metadata, metrics)
    print("Selected", winner, "\n", json.dumps(test, indent=2))
    return metadata, metrics


if __name__ == "__main__":
    run()

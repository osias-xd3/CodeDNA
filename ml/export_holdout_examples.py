"""Export a small, deterministic subset of sealed holdout rows for Model Lab.

Selection rule (non-cherry-picked): sort `test_csv_line_numbers` from
`ml/artifacts/model_metadata.json` ascending, then take the first 3 rows with
label 0 and the first 3 rows with label 1.

Run from the project root:
    .venv-phase4/bin/python -m ml.export_holdout_examples
"""
import json

from ml.experiment_data import FEATURES, ML, OFFLINE, RELEASE, load_data

OUT = ML / "artifacts" / "holdout_examples.json"
PER_CLASS = 3


def build_holdout_examples() -> dict:
    metadata = json.loads((ML / "artifacts" / "model_metadata.json").read_text(encoding="utf-8"))
    rows, _ = load_data()
    holdout_lines = sorted(int(line) for line in metadata["test_csv_line_numbers"])

    selected_lines = [
        line for line in holdout_lines if rows[line][1] == 0
    ][:PER_CLASS] + [
        line for line in holdout_lines if rows[line][1] == 1
    ][:PER_CLASS]

    examples = []
    for idx, line in enumerate(selected_lines, start=1):
        vector, label = rows[line]
        examples.append(
            {
                "id": f"holdout-{line}",
                "name": f"Example {idx} (CSV line {line}, actual {label})",
                "csv_line_number": line,
                "label": label,
                "label_name": "Long Method" if label == 1 else "Non-smelly",
                "features": dict(zip(FEATURES, vector, strict=True)),
            }
        )

    return {
        "available": True,
        "scope": "offline_table_only",
        "demo_label": "Metric-based ML classification demonstration.",
        "live_validated": False,
        "live_predictions_available": False,
        "dataset_doi": RELEASE["dataset_doi"],
        "dataset_sha256": RELEASE["dataset_sha256"],
        "license": "CC BY 4.0",
        "attribution": (
            "Subset of Python_LongMethodSmell_Dataset.csv by Rana Sandouka and Hamoud Aljamaan "
            "(2023), Zenodo v1 (doi:10.5281/zenodo.7512516), used under CC BY 4.0."
        ),
        "selection_rule": (
            "Sorted sealed holdout test_csv_line_numbers ascending; first 3 rows with label 0 "
            "and first 3 rows with label 1 (not selected by model accuracy)."
        ),
        "feature_schema_version": OFFLINE["version"],
        "ordered_features": FEATURES,
        "examples": examples,
    }


def main() -> None:
    payload = build_holdout_examples()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(payload['examples'])} holdout examples to {OUT}")


if __name__ == "__main__":
    main()

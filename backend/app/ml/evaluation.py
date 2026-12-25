"""Read-only loader for trusted local ML artifacts under ml/artifacts/."""
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
DEFAULT_LIVE_SCHEMA_PATH = REPO_ROOT / "ml" / "feature_schema.json"

_EXPECTED_ARTIFACTS = (
    "model.joblib",
    "model_metadata.json",
    "metrics.json",
    "feature_schema.json",
    "baseline_cv.csv",
    "baseline_cv.svg",
    "comparison.csv",
    "comparison.png",
    "confusion_matrix.png",
)


def _read_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _present_artifacts(artifacts_dir: Path) -> list[str]:
    if not artifacts_dir.is_dir():
        return []
    return [name for name in _EXPECTED_ARTIFACTS if (artifacts_dir / name).is_file()]


def _live_schema_state(live_schema_path: Path) -> tuple[bool, str]:
    schema = _read_json(live_schema_path)
    if schema is None:
        return False, "Live feature schema is missing or unreadable."
    features = schema.get("ordered_features")
    status = schema.get("status")
    if status != "ready" or not isinstance(features, list) or not features:
        reason = schema.get("reason") or (
            "Live feature extraction compatibility with the published dataset is unverified."
        )
        return False, str(reason)
    return True, "Live feature schema verified."


def get_model_status(
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    live_schema_path: Path = DEFAULT_LIVE_SCHEMA_PATH,
) -> dict[str, Any]:
    """Report real offline artifact status and live inference availability."""
    present = _present_artifacts(artifacts_dir)
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    metrics = _read_json(artifacts_dir / "metrics.json")
    live_schema_ready, live_reason = _live_schema_state(live_schema_path)

    model_file_exists = (artifacts_dir / "model.joblib").is_file()
    if metadata is None:
        return {
            "status": "unavailable",
            "training_status": "unavailable",
            "model_version": None,
            "selected_model": None,
            "selected_parameters": None,
            "scope": None,
            "offline_model_available": False,
            "live_validated": False,
            "live_predictions_available": False,
            "reason": "ML model metadata is missing or unreadable in ml/artifacts/.",
            "artifact_files": present,
        }

    training_status = str(metadata.get("status") or "unavailable")
    scope = metadata.get("scope")
    offline_trained = training_status == "trained" and model_file_exists
    live_validated = bool(metadata.get("live_validated", False)) and live_schema_ready
    live_predictions_available = offline_trained and live_validated

    if offline_trained:
        status = str(scope) if scope else "offline_table_only"
        reason = (
            "Offline model is trained on the published Long Method CSV, but live source "
            f"prediction is unavailable: {live_reason}"
            if not live_predictions_available
            else "Model is trained and validated for live source extraction."
        )
    elif metrics is not None and metrics.get("status") == "baseline_cv_only":
        status = "baseline_cv_only"
        reason = str(metadata.get("reason") or "Only baseline cross-validation is available.")
    else:
        status = "unavailable"
        reason = str(metadata.get("reason") or "No trained model artifact is available.")

    return {
        "status": status,
        "training_status": training_status if (offline_trained or training_status != "trained") else "missing_artifact",
        "model_version": metadata.get("model_version"),
        "selected_model": metadata.get("selected") if offline_trained else None,
        "selected_parameters": metadata.get("selected_parameters") if offline_trained else None,
        "scope": scope,
        "offline_model_available": offline_trained,
        "live_validated": live_validated,
        "live_predictions_available": live_predictions_available,
        "reason": reason,
        "artifact_files": present,
    }


def _summarize_cv(cv_data: Any) -> dict[str, Any]:
    if not isinstance(cv_data, dict):
        return {}
    summary: dict[str, Any] = {}
    for candidate, details in cv_data.items():
        if not isinstance(details, dict):
            continue
        summary[candidate] = {
            "mean": details.get("mean"),
            "sd": details.get("sd"),
            "folds": details.get("folds"),
        }
    return summary


def get_evaluation(
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    live_schema_path: Path = DEFAULT_LIVE_SCHEMA_PATH,
) -> dict[str, Any]:
    """Return real saved offline evaluation metrics or an explicit unavailable payload."""
    model_status = get_model_status(artifacts_dir=artifacts_dir, live_schema_path=live_schema_path)
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    metrics = _read_json(artifacts_dir / "metrics.json")
    offline_schema = _read_json(artifacts_dir / "feature_schema.json")

    if metadata is None or metrics is None:
        return {
            "available": False,
            **model_status,
            "dataset": None,
            "feature_schema": offline_schema,
            "positive_label": None,
            "confusion_matrix_order": None,
            "cv": None,
            "test": None,
            "artifacts_directory": "ml/artifacts",
        }

    folds = metadata.get("train_validation_folds_csv_line_numbers")
    holdout = metadata.get("test_csv_line_numbers")
    fold_sizes = [len(fold) for fold in folds] if isinstance(folds, list) else None
    train_size = sum(fold_sizes) if fold_sizes is not None else None
    test_size = len(holdout) if isinstance(holdout, list) else None
    phase2_schema = metadata.get("phase2_schema") if isinstance(metadata.get("phase2_schema"), dict) else {}

    dataset = {
        "doi": phase2_schema.get("dataset_doi"),
        "sha256": phase2_schema.get("dataset_sha256"),
        "target_column": phase2_schema.get("target_column_verbatim"),
        "removed_duplicates": metadata.get("removed_duplicates"),
        "unique_records": (
            train_size + test_size if train_size is not None and test_size is not None else None
        ),
        "train_size": train_size,
        "test_size": test_size,
        "fold_sizes": fold_sizes,
        "seed": metadata.get("seed"),
        "split_description": metadata.get("split"),
        "selection_criterion": metadata.get("selection"),
        "identifiers_available": False,
    }

    test_metrics = metrics.get("test")
    has_test_eval = model_status["offline_model_available"] and isinstance(test_metrics, dict)

    return {
        "available": has_test_eval,
        **model_status,
        "dataset": dataset,
        "python_version": metadata.get("python"),
        "package_versions": metadata.get("versions"),
        "feature_schema": {
            "offline": offline_schema,
            "live_status": phase2_schema.get("status"),
            "live_ordered_features": phase2_schema.get("ordered_features", []),
            "live_reason": phase2_schema.get("reason"),
        },
        "positive_label": metrics.get("positive_label"),
        "confusion_matrix_order": metrics.get("confusion_matrix_order", [0, 1]),
        "cv": _summarize_cv(metrics.get("cv")),
        "test": test_metrics if has_test_eval else None,
        "artifacts_directory": "ml/artifacts",
    }

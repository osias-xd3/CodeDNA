"""Read-only loader and offline inference helper for trusted local artifacts in ml/artifacts/."""
import json
import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
DEFAULT_LIVE_SCHEMA_PATH = REPO_ROOT / "ml" / "feature_schema.json"

OFFLINE_DEMO_LABEL = "Metric-based ML classification demonstration."


class ModelUnavailableError(RuntimeError):
    """Raised when trusted local model artifacts are missing or unreadable."""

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
    "holdout_examples.json",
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


def get_holdout_examples(
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Return reproducibly exported sealed holdout examples for offline demo use."""
    payload = _read_json(artifacts_dir / "holdout_examples.json")
    if payload is None or not isinstance(payload.get("examples"), list):
        return {
            "available": False,
            "scope": "offline_table_only",
            "demo_label": OFFLINE_DEMO_LABEL,
            "live_validated": False,
            "live_predictions_available": False,
            "examples": [],
            "reason": "Holdout demo examples are unavailable in ml/artifacts/.",
        }
    return {
        **payload,
        "available": True,
        "scope": "offline_table_only",
        "demo_label": OFFLINE_DEMO_LABEL,
        "live_validated": False,
        "live_predictions_available": False,
    }


def predict_offline_metrics(
    features: dict[str, Any],
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run the trusted offline Decision Tree pipeline on ordered tabular features."""
    model_path = artifacts_dir / "model.joblib"
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    schema = _read_json(artifacts_dir / "feature_schema.json")
    if (
        not model_path.is_file()
        or metadata is None
        or metadata.get("status") != "trained"
        or schema is None
    ):
        raise ModelUnavailableError(
            "Offline trained model artifact or feature schema is unavailable in ml/artifacts/."
        )

    ordered_features = schema.get("ordered_features")
    if not isinstance(ordered_features, list) or not ordered_features:
        raise ModelUnavailableError("Offline feature schema does not define ordered features.")

    if not isinstance(features, dict):
        raise TypeError("Features must be an object mapping feature names to numbers.")

    expected = set(ordered_features)
    provided = set(features.keys())
    missing = [name for name in ordered_features if name not in provided]
    extra = sorted(provided - expected)
    if missing or extra:
        parts = []
        if missing:
            parts.append(f"missing features: {', '.join(missing)}")
        if extra:
            parts.append(f"unexpected features: {', '.join(extra)}")
        raise ValueError("Invalid offline feature set (" + "; ".join(parts) + ").")

    ordered_values: list[float] = []
    for name in ordered_features:
        raw = features[name]
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError(f"Feature '{name}' must be a finite number.")
        val = float(raw)
        if not math.isfinite(val):
            raise ValueError(f"Feature '{name}' must be a finite number.")
        ordered_values.append(val)

    try:
        pipeline = joblib.load(model_path)
    except Exception as exc:  # pragma: no cover - defensive artifact guard
        raise ModelUnavailableError("Failed to load trusted offline model artifact.") from exc

    frame = pd.DataFrame([ordered_values], columns=ordered_features)
    if hasattr(pipeline, "feature_names_in_") and list(pipeline.feature_names_in_) != ordered_features:
        raise ModelUnavailableError("Loaded model feature order does not match offline schema.")

    prediction = int(pipeline.predict(frame)[0])
    probabilities: dict[str, float] | None = None
    if hasattr(pipeline, "predict_proba"):
        probs = pipeline.predict_proba(frame)[0]
        classes = list(getattr(pipeline, "classes_", [0, 1]))
        probabilities = {str(int(cls)): round(float(prob), 6) for cls, prob in zip(classes, probs, strict=True)}

    return {
        "prediction": prediction,
        "label": "Long Method" if prediction == 1 else "Non-smelly",
        "probabilities": probabilities,
        "model_version": metadata.get("model_version"),
        "selected_model": metadata.get("selected"),
        "feature_schema_version": schema.get("version"),
        "ordered_features": ordered_features,
        "scope": "offline_table_only",
        "demo_label": OFFLINE_DEMO_LABEL,
        "live_validated": False,
        "live_predictions_available": False,
    }

"""Read-only loader and offline multi-model inference for trusted artifacts in ml/artifacts/."""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

from .explain import explain_decision_tree
from .reliability import (
    DEFAULT_REFERENCE_PROFILE_PATH,
    DEFAULT_SENSITIVITY_MARGIN,
    build_reliability_summary,
    check_training_distribution,
    compute_disagreement,
    compute_threshold_sensitivity,
    load_reference_profile,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_ARTIFACTS_DIR = REPO_ROOT / "ml" / "artifacts"
DEFAULT_LIVE_SCHEMA_PATH = REPO_ROOT / "ml" / "feature_schema.json"

OFFLINE_DEMO_LABEL = "Metric-based ML classification demonstration."

SUPPORTED_MODELS: tuple[str, ...] = (
    "decision_tree",
    "logistic_regression",
    "random_forest",
    "knn",
    "svm",
)

MODEL_DISPLAY_NAMES: dict[str, str] = {
    "decision_tree": "Decision Tree",
    "logistic_regression": "Logistic Regression",
    "random_forest": "Random Forest",
    "knn": "K-Nearest Neighbors",
    "svm": "Support Vector Machine",
}

DEFAULT_MODEL = "decision_tree"
DEFAULT_THRESHOLD = 0.50

# In-memory cache keyed by (resolved_path, st_mtime_ns, st_size).
_PIPELINE_CACHE: dict[tuple[str, int, int], Any] = {}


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
    "confusion_matrices.png",
    "cv_folds.png",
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
    present = [name for name in _EXPECTED_ARTIFACTS if (artifacts_dir / name).is_file()]
    models_dir = artifacts_dir / "models"
    if models_dir.is_dir():
        for name in SUPPORTED_MODELS:
            rel = f"models/{name}.joblib"
            if (artifacts_dir / rel).is_file():
                present.append(rel)
    return present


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


def validate_model_id(model_id: str | None) -> str:
    """Validate requested model identifier strictly against the allowlist."""
    if model_id is None:
        return DEFAULT_MODEL
    if not isinstance(model_id, str) or model_id not in SUPPORTED_MODELS:
        allowed = ", ".join(SUPPORTED_MODELS)
        raise ValueError(f"Unsupported model_id '{model_id}'. Allowed values: {allowed}.")
    return model_id


def validate_threshold(threshold: float | None) -> float:
    """Validate classification threshold as a finite float within [0.0, 1.0]."""
    if threshold is None:
        return DEFAULT_THRESHOLD
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)):
        raise TypeError("Threshold must be a finite number between 0.0 and 1.0.")
    val = float(threshold)
    if not math.isfinite(val):
        raise ValueError("Threshold must be a finite number between 0.0 and 1.0.")
    if val < 0.0 or val > 1.0:
        raise ValueError("Threshold must be between 0.0 and 1.0 inclusive.")
    return val


def _resolve_model_path(
    model_id: str,
    metadata: dict[str, Any],
    artifacts_dir: Path,
) -> Path | None:
    """Resolve a model artifact path strictly inside trusted local artifacts_dir."""
    root = artifacts_dir.resolve()
    saved_models = metadata.get("saved_models")
    candidates: list[Path] = []
    if isinstance(saved_models, dict) and isinstance(saved_models.get(model_id), str):
        candidates.append(artifacts_dir / saved_models[model_id])
    # Fallback only for the preserved root model when metadata matches.
    if model_id == metadata.get("selected", DEFAULT_MODEL):
        candidates.append(artifacts_dir / "model.joblib")

    for candidate in candidates:
        try:
            resolved = candidate.resolve()
        except OSError:
            continue
        if not resolved.is_relative_to(root):
            continue
        if resolved.is_file():
            return resolved
    return None


def _load_pipeline(model_path: Path) -> Any:
    """Load a trusted local Joblib pipeline with mtime/size-aware caching."""
    try:
        resolved = model_path.resolve()
        stat = resolved.stat()
    except OSError as exc:
        raise ModelUnavailableError(f"Trusted model artifact is inaccessible: {model_path.name}.") from exc
    cache_key = (str(resolved), stat.st_mtime_ns, stat.st_size)
    if cache_key in _PIPELINE_CACHE:
        return _PIPELINE_CACHE[cache_key]
    try:
        pipeline = joblib.load(resolved)
    except Exception as exc:
        raise ModelUnavailableError(f"Failed to load trusted model artifact '{model_path.name}'.") from exc
    _PIPELINE_CACHE[cache_key] = pipeline
    return pipeline


def list_models(
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    live_schema_path: Path = DEFAULT_LIVE_SCHEMA_PATH,
) -> dict[str, Any]:
    """Expose availability, display names, and real evaluation summaries for all 5 models."""
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    metrics = _read_json(artifacts_dir / "metrics.json")
    live_schema_ready, _live_reason = _live_schema_state(live_schema_path)

    training_status = str(metadata.get("status") or "unavailable") if metadata else "unavailable"
    is_trained = metadata is not None and training_status == "trained"
    default_model = (
        str(metadata.get("selected"))
        if metadata and metadata.get("selected") in SUPPORTED_MODELS
        else DEFAULT_MODEL
    )
    best_params = metadata.get("best_parameters") if metadata and isinstance(metadata.get("best_parameters"), dict) else {}
    cv_data = metrics.get("cv") if metrics and isinstance(metrics.get("cv"), dict) else {}
    test_data = metrics.get("test") if metrics and isinstance(metrics.get("test"), dict) else {}

    models: list[dict[str, Any]] = []
    for model_id in SUPPORTED_MODELS:
        resolved = _resolve_model_path(model_id, metadata, artifacts_dir) if is_trained else None
        available = resolved is not None
        if not is_trained:
            reason = "Offline trained artifacts are unavailable in ml/artifacts/."
        elif not available:
            reason = f"Saved pipeline for '{model_id}' is missing from ml/artifacts/."
        else:
            reason = None

        rel_path: str | None = None
        if resolved is not None:
            try:
                rel_path = resolved.relative_to(artifacts_dir.resolve()).as_posix()
            except ValueError:
                rel_path = resolved.name

        cv_entry = cv_data.get(model_id)
        cv_summary = (
            {"mean": cv_entry.get("mean"), "sd": cv_entry.get("sd")}
            if isinstance(cv_entry, dict)
            else None
        )
        test_entry = test_data.get(model_id) if isinstance(test_data.get(model_id), dict) else None

        models.append(
            {
                "id": model_id,
                "display_name": MODEL_DISPLAY_NAMES[model_id],
                "is_default": model_id == default_model,
                "available": available,
                "reason": reason,
                "artifact_path": rel_path,
                "best_parameters": best_params.get(model_id),
                "cv_summary": cv_summary,
                "test_summary": test_entry,
            }
        )

    live_validated = bool(metadata.get("live_validated", False)) and live_schema_ready if metadata else False
    any_available = any(m["available"] for m in models)
    return {
        "default_model": default_model,
        "default_threshold": DEFAULT_THRESHOLD,
        "offline_model_available": any_available,
        "live_validated": live_validated,
        "live_predictions_available": any_available and live_validated,
        "holdout_reused": bool(metadata.get("holdout_reused", False)) if metadata else False,
        "models": models,
    }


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
    models_payload = list_models(artifacts_dir=artifacts_dir, live_schema_path=live_schema_path)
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
            "models": models_payload["models"],
            "default_model": models_payload["default_model"],
            "default_threshold": DEFAULT_THRESHOLD,
            "holdout_reused": False,
            "holdout_reuse_note": None,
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
        "models": models_payload["models"],
        "default_model": models_payload["default_model"],
        "default_threshold": DEFAULT_THRESHOLD,
        "holdout_reused": bool(metadata.get("holdout_reused", False)),
        "holdout_reuse_note": metadata.get("holdout_reuse_note"),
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


def _validate_and_order_features(
    features: dict[str, Any],
    ordered_features: list[str],
) -> tuple[list[float], dict[str, float]]:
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
    ordered_map: dict[str, float] = {}
    for name in ordered_features:
        raw = features[name]
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError(f"Feature '{name}' must be a finite number.")
        val = float(raw)
        if not math.isfinite(val):
            raise ValueError(f"Feature '{name}' must be a finite number.")
        ordered_values.append(val)
        ordered_map[name] = val
    return ordered_values, ordered_map


def _evaluate_pipeline_proba(
    pipeline: Any,
    frame: pd.DataFrame,
    ordered_features: list[str],
    model_id: str,
) -> tuple[list[int], list[float], float]:
    if hasattr(pipeline, "feature_names_in_") and list(pipeline.feature_names_in_) != ordered_features:
        raise ModelUnavailableError("Loaded model feature order does not match offline schema.")
    if not hasattr(pipeline, "predict_proba"):
        raise ModelUnavailableError(
            f"Model '{model_id}' does not expose predict_proba for threshold classification."
        )
    classes_raw = getattr(pipeline, "classes_", None)
    if classes_raw is None:
        raise ModelUnavailableError(f"Model '{model_id}' does not expose class ordering.")
    classes = [int(c) for c in classes_raw]
    if 1 not in classes:
        raise ModelUnavailableError(
            f"Model '{model_id}' class labels {classes} do not contain positive label 1."
        )
    try:
        probs_row = pipeline.predict_proba(frame)[0]
    except Exception as exc:
        raise ModelUnavailableError(f"Inference failed for model '{model_id}'.") from exc
    prob_values = [float(p) for p in probs_row]
    if len(prob_values) != len(classes) or not all(math.isfinite(p) for p in prob_values):
        raise ModelUnavailableError(f"Model '{model_id}' returned invalid probabilities.")
    return classes, prob_values, prob_values[classes.index(1)]


def _build_reliability_bundle(
    ordered_map: dict[str, float],
    frame: pd.DataFrame,
    ordered_features: list[str],
    metadata: dict[str, Any],
    artifacts_dir: Path,
    selected_model_id: str,
    selected_prob_pos: float,
    applied_threshold: float,
    *,
    cached_selected_pipeline: Any | None = None,
    reference_profile_path: Path | None = None,
) -> dict[str, Any]:
    ref_path = (
        reference_profile_path
        if reference_profile_path is not None
        else (
            artifacts_dir / "advanced_features" / "training_reference_profile.json"
            if artifacts_dir != DEFAULT_ARTIFACTS_DIR
            else DEFAULT_REFERENCE_PROFILE_PATH
        )
    )
    profile = load_reference_profile(ref_path)
    distribution = check_training_distribution(ordered_map, profile)

    per_model: list[dict[str, Any]] = []
    for mid in SUPPORTED_MODELS:
        if mid == selected_model_id and cached_selected_pipeline is not None:
            p_pos = selected_prob_pos
            pred = 1 if p_pos >= applied_threshold else 0
            per_model.append(
                {
                    "id": mid,
                    "display_name": MODEL_DISPLAY_NAMES[mid],
                    "available": True,
                    "reason": None,
                    "positive_probability": round(p_pos, 6),
                    "prediction": pred,
                    "label": "Long Method" if pred == 1 else "Non-smelly",
                    "threshold": applied_threshold,
                    "is_selected": True,
                }
            )
            continue

        mpath = _resolve_model_path(mid, metadata, artifacts_dir)
        if mpath is None:
            per_model.append(
                {
                    "id": mid,
                    "display_name": MODEL_DISPLAY_NAMES[mid],
                    "available": False,
                    "reason": f"Saved pipeline for '{mid}' is missing.",
                    "positive_probability": None,
                    "prediction": None,
                    "label": None,
                    "threshold": applied_threshold,
                    "is_selected": mid == selected_model_id,
                }
            )
            continue
        try:
            pipe = _load_pipeline(mpath)
            _cls, _pvals, p_pos = _evaluate_pipeline_proba(pipe, frame, ordered_features, mid)
        except ModelUnavailableError as exc:
            per_model.append(
                {
                    "id": mid,
                    "display_name": MODEL_DISPLAY_NAMES[mid],
                    "available": False,
                    "reason": str(exc),
                    "positive_probability": None,
                    "prediction": None,
                    "label": None,
                    "threshold": applied_threshold,
                    "is_selected": mid == selected_model_id,
                }
            )
            continue
        pred = 1 if p_pos >= applied_threshold else 0
        per_model.append(
            {
                "id": mid,
                "display_name": MODEL_DISPLAY_NAMES[mid],
                "available": True,
                "reason": None,
                "positive_probability": round(p_pos, 6),
                "prediction": pred,
                "label": "Long Method" if pred == 1 else "Non-smelly",
                "threshold": applied_threshold,
                "is_selected": mid == selected_model_id,
            }
        )

    disagreement = compute_disagreement(per_model, threshold=applied_threshold)
    sensitivity = compute_threshold_sensitivity(
        selected_prob_pos, applied_threshold, margin=DEFAULT_SENSITIVITY_MARGIN
    )
    summary_messages = build_reliability_summary(distribution, disagreement, sensitivity)
    return {
        "available": True,
        "selected_model_id": selected_model_id,
        "distribution": distribution,
        "disagreement": disagreement,
        "threshold_sensitivity": sensitivity,
        "summary_messages": summary_messages,
        "limitations": [
            "Diagnostic indicators are reported separately — there is no composite reliability percentage or guaranteed correctness score.",
            "Training-distribution, disagreement, and threshold-sensitivity signals are descriptive heuristics and not calibrated probabilities.",
        ],
    }


def explain_offline_metrics(
    features: dict[str, Any],
    *,
    model_id: str | None = None,
    threshold: float | None = None,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Return exact Decision Tree explanation (or honest unavailable notice for other models)."""
    resolved_model_id = validate_model_id(model_id)
    applied_threshold = validate_threshold(threshold)
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    schema = _read_json(artifacts_dir / "feature_schema.json")
    if metadata is None or metadata.get("status") != "trained" or schema is None:
        raise ModelUnavailableError("Offline model artifact or schema is unavailable.")
    ordered_features = schema.get("ordered_features")
    if not isinstance(ordered_features, list) or not ordered_features:
        raise ModelUnavailableError("Offline feature schema does not define ordered features.")
    ordered_values, _ordered_map = _validate_and_order_features(features, ordered_features)

    if resolved_model_id != "decision_tree":
        return explain_decision_tree(
            None, ordered_values, ordered_features, applied_threshold, resolved_model_id
        )

    model_path = _resolve_model_path(resolved_model_id, metadata, artifacts_dir)
    if model_path is None:
        raise ModelUnavailableError("Saved Decision Tree pipeline is unavailable in ml/artifacts/.")
    pipeline = _load_pipeline(model_path)
    return explain_decision_tree(
        pipeline, ordered_values, ordered_features, applied_threshold, resolved_model_id
    )


def get_reliability_diagnostics(
    features: dict[str, Any],
    *,
    model_id: str | None = None,
    threshold: float | None = None,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
    reference_profile_path: Path | None = None,
) -> dict[str, Any]:
    """Return standalone Part C reliability diagnostics for a validated 19-feature vector."""
    resolved_model_id = validate_model_id(model_id)
    applied_threshold = validate_threshold(threshold)
    metadata = _read_json(artifacts_dir / "model_metadata.json")
    schema = _read_json(artifacts_dir / "feature_schema.json")
    if metadata is None or metadata.get("status") != "trained" or schema is None:
        raise ModelUnavailableError("Offline model artifact or schema is unavailable.")
    ordered_features = schema.get("ordered_features")
    if not isinstance(ordered_features, list) or not ordered_features:
        raise ModelUnavailableError("Offline feature schema does not define ordered features.")
    ordered_values, ordered_map = _validate_and_order_features(features, ordered_features)
    model_path = _resolve_model_path(resolved_model_id, metadata, artifacts_dir)
    if model_path is None:
        raise ModelUnavailableError(
            f"Saved model artifact for '{resolved_model_id}' is unavailable in ml/artifacts/."
        )
    pipeline = _load_pipeline(model_path)
    frame = pd.DataFrame([ordered_values], columns=ordered_features)
    _cls, _pvals, prob_pos_raw = _evaluate_pipeline_proba(
        pipeline, frame, ordered_features, resolved_model_id
    )
    return _build_reliability_bundle(
        ordered_map,
        frame,
        ordered_features,
        metadata,
        artifacts_dir,
        resolved_model_id,
        prob_pos_raw,
        applied_threshold,
        cached_selected_pipeline=pipeline,
        reference_profile_path=reference_profile_path,
    )


def predict_offline_metrics(
    features: dict[str, Any],
    *,
    model_id: str | None = None,
    threshold: float | None = None,
    artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Run a selected trusted offline pipeline on ordered 19-feature tabular inputs."""
    resolved_model_id = validate_model_id(model_id)
    applied_threshold = validate_threshold(threshold)

    metadata = _read_json(artifacts_dir / "model_metadata.json")
    schema = _read_json(artifacts_dir / "feature_schema.json")
    if metadata is None or metadata.get("status") != "trained" or schema is None:
        raise ModelUnavailableError(
            "Offline trained model artifact or feature schema is unavailable in ml/artifacts/."
        )

    model_path = _resolve_model_path(resolved_model_id, metadata, artifacts_dir)
    if model_path is None:
        raise ModelUnavailableError(
            f"Saved model artifact for '{resolved_model_id}' is unavailable in ml/artifacts/."
        )

    ordered_features = schema.get("ordered_features")
    if not isinstance(ordered_features, list) or not ordered_features:
        raise ModelUnavailableError("Offline feature schema does not define ordered features.")

    ordered_values, ordered_map = _validate_and_order_features(features, ordered_features)
    pipeline = _load_pipeline(model_path)
    frame = pd.DataFrame([ordered_values], columns=ordered_features)
    classes, prob_values, prob_pos_raw = _evaluate_pipeline_proba(
        pipeline, frame, ordered_features, resolved_model_id
    )

    prediction = 1 if prob_pos_raw >= applied_threshold else 0
    probabilities = {str(cls): round(prob, 6) for cls, prob in zip(classes, prob_values, strict=True)}
    default_model = (
        str(metadata.get("selected"))
        if metadata.get("selected") in SUPPORTED_MODELS
        else DEFAULT_MODEL
    )

    explanation = explain_decision_tree(
        pipeline, ordered_values, ordered_features, applied_threshold, resolved_model_id
    )
    reliability = _build_reliability_bundle(
        ordered_map,
        frame,
        ordered_features,
        metadata,
        artifacts_dir,
        resolved_model_id,
        prob_pos_raw,
        applied_threshold,
        cached_selected_pipeline=pipeline,
    )

    warnings = [
        "Metric-based offline demonstration only; live Python source-code ML inference remains disabled.",
        "Predicted probabilities are model estimates, not guaranteed confidence or correctness.",
    ]
    if metadata.get("holdout_reused"):
        warnings.append(
            "Comparison holdout split (n = 163) was reused from Phase 5; models were selected on 5-fold training CV only."
        )

    return {
        "prediction": prediction,
        "label": "Long Method" if prediction == 1 else "Non-smelly",
        "positive_probability": round(prob_pos_raw, 6),
        "probabilities": probabilities,
        "threshold": applied_threshold,
        "model_id": resolved_model_id,
        "display_name": MODEL_DISPLAY_NAMES[resolved_model_id],
        "default_model": default_model,
        "model_version": metadata.get("model_version"),
        "selected_model": resolved_model_id,
        "feature_schema_version": schema.get("version"),
        "ordered_features": ordered_features,
        "scope": "offline_table_only",
        "demo_label": OFFLINE_DEMO_LABEL,
        "prediction_available": True,
        "live_validated": False,
        "live_predictions_available": False,
        "warnings": warnings,
        "explanation": explanation,
        "reliability": reliability,
    }

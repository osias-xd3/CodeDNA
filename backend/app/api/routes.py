"""HTTP routes for CodeDNA."""
from pathlib import PurePosixPath
from typing import Any

from fastapi import APIRouter, HTTPException

from app.analysis import InputError, analyze
from app.ml import (
    MODEL_DISPLAY_NAMES,
    ModelUnavailableError,
    explain_offline_metrics,
    get_evaluation,
    get_holdout_examples,
    get_model_status,
    get_reliability_diagnostics,
    list_models,
    load_reference_profile,
    predict_offline_metrics,
    validate_model_id,
    validate_threshold,
)

from .compare import build_recommendations, compare_results
from .schemas import AnalyzeRequest, CompareRequest, OfflinePredictRequest

router = APIRouter(prefix="/api")


def _safe_filename(filename: str | None) -> str | None:
    if filename is None:
        return None
    normalized = filename.replace("\\", "/").strip()
    if not normalized:
        return None
    return PurePosixPath(normalized).name or None


def _run_analysis(
    code: str,
    filename: str | None,
    label: str | None = None,
    model_id: str | None = None,
    threshold: float | None = None,
) -> dict[str, Any]:
    try:
        resolved_model_id = validate_model_id(model_id)
        applied_threshold = validate_threshold(threshold)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        report = analyze(code)
    except InputError as exc:
        prefix = f"{label}: " if label else ""
        raise HTTPException(status_code=422, detail=f"{prefix}{exc}") from exc
    model_status = get_model_status()
    models_info = list_models()
    selected_entry = next((m for m in models_info["models"] if m["id"] == resolved_model_id), None)
    return {
        **report,
        "filename": _safe_filename(filename),
        "recommendations": build_recommendations(report["findings"]),
        "model_status": model_status,
        "ml_config": {
            "model_id": resolved_model_id,
            "display_name": MODEL_DISPLAY_NAMES[resolved_model_id],
            "model_available": (
                model_status["offline_model_available"]
                and bool(selected_entry["available"])
                if selected_entry
                else False
            ),
            "threshold": applied_threshold,
            "default_model": models_info["default_model"],
            "default_threshold": models_info["default_threshold"],
            "live_validated": model_status["live_validated"],
            "live_predictions_available": model_status["live_predictions_available"],
        },
        "live_predictions_available": model_status["live_predictions_available"],
        "predictions": [],
    }


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "stage": "phase5"}


@router.post("/analyze")
def analyze_code(payload: AnalyzeRequest) -> dict[str, Any]:
    return _run_analysis(
        payload.code,
        payload.filename,
        model_id=payload.model_id,
        threshold=payload.threshold,
    )


@router.post("/compare")
def compare_code(payload: CompareRequest) -> dict[str, Any]:
    before = _run_analysis(payload.before, payload.before_filename, label="before")
    after = _run_analysis(payload.after, payload.after_filename, label="after")
    return compare_results(before, after)


@router.get("/evaluation")
def evaluation() -> dict[str, Any]:
    return get_evaluation()


@router.get("/evaluation/models")
def evaluation_models() -> dict[str, Any]:
    return list_models()


@router.get("/evaluation/examples")
def evaluation_examples() -> dict[str, Any]:
    return get_holdout_examples()


@router.post("/evaluation/predict")
def evaluation_predict(payload: OfflinePredictRequest) -> dict[str, Any]:
    try:
        return predict_offline_metrics(
            payload.features,
            model_id=payload.model_id,
            threshold=payload.threshold,
        )
    except ModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/evaluation/explain")
def evaluation_explain(payload: OfflinePredictRequest) -> dict[str, Any]:
    try:
        return explain_offline_metrics(
            payload.features,
            model_id=payload.model_id,
            threshold=payload.threshold,
        )
    except ModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/evaluation/reliability")
def evaluation_reliability(payload: OfflinePredictRequest) -> dict[str, Any]:
    try:
        return get_reliability_diagnostics(
            payload.features,
            model_id=payload.model_id,
            threshold=payload.threshold,
        )
    except ModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/evaluation/reference-profile")
def evaluation_reference_profile() -> dict[str, Any]:
    profile = load_reference_profile()
    if profile is None:
        return {"available": False, "reason": "Training reference profile artifact is unavailable."}
    return {"available": True, **profile}

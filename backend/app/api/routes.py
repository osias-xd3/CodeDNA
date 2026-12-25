"""HTTP routes for CodeDNA."""
from pathlib import PurePosixPath
from typing import Any

from fastapi import APIRouter, HTTPException

from app.analysis import InputError, analyze
from app.ml import get_evaluation, get_model_status

from .compare import build_recommendations, compare_results
from .schemas import AnalyzeRequest, CompareRequest

router = APIRouter(prefix="/api")


def _safe_filename(filename: str | None) -> str | None:
    if filename is None:
        return None
    normalized = filename.replace("\\", "/").strip()
    if not normalized:
        return None
    return PurePosixPath(normalized).name or None


def _run_analysis(code: str, filename: str | None, label: str | None = None) -> dict[str, Any]:
    try:
        report = analyze(code)
    except InputError as exc:
        prefix = f"{label}: " if label else ""
        raise HTTPException(status_code=422, detail=f"{prefix}{exc}") from exc
    model_status = get_model_status()
    return {
        **report,
        "filename": _safe_filename(filename),
        "recommendations": build_recommendations(report["findings"]),
        "model_status": model_status,
        "live_predictions_available": model_status["live_predictions_available"],
        "predictions": [],
    }


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "stage": "phase5"}


@router.post("/analyze")
def analyze_code(payload: AnalyzeRequest) -> dict[str, Any]:
    return _run_analysis(payload.code, payload.filename)


@router.post("/compare")
def compare_code(payload: CompareRequest) -> dict[str, Any]:
    before = _run_analysis(payload.before, payload.before_filename, label="before")
    after = _run_analysis(payload.after, payload.after_filename, label="after")
    return compare_results(before, after)


@router.get("/evaluation")
def evaluation() -> dict[str, Any]:
    return get_evaluation()

"""Public interface for backend ML status, evaluation loading, and offline demo inference."""
from .evaluation import (
    DEFAULT_ARTIFACTS_DIR,
    OFFLINE_DEMO_LABEL,
    ModelUnavailableError,
    get_evaluation,
    get_holdout_examples,
    get_model_status,
    predict_offline_metrics,
)

__all__ = [
    "DEFAULT_ARTIFACTS_DIR",
    "OFFLINE_DEMO_LABEL",
    "ModelUnavailableError",
    "get_evaluation",
    "get_holdout_examples",
    "get_model_status",
    "predict_offline_metrics",
]

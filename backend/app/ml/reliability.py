"""Prediction reliability diagnostics: training distribution, disagreement, and sensitivity.

All diagnostic thresholds are fixed a priori (IQR fence 1.5x / extreme 3.0x, threshold
sensitivity margin 0.05) and NEVER tuned on the reused holdout split. These signals are
presented separately without fabricating a composite reliability percentage.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

IQR_MULTIPLIER = 1.5
EXTREME_IQR_MULTIPLIER = 3.0
DEFAULT_SENSITIVITY_MARGIN = 0.05

DEFAULT_REFERENCE_PROFILE_PATH = (
    Path(__file__).resolve().parents[3]
    / "ml"
    / "artifacts"
    / "advanced_features"
    / "training_reference_profile.json"
)


def load_reference_profile(path: Path = DEFAULT_REFERENCE_PROFILE_PATH) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("features"), dict):
        return None
    return data


def check_training_distribution(
    features: dict[str, float],
    reference_profile: dict[str, Any] | None,
) -> dict[str, Any]:
    """Compare submitted feature vector marginally against training-only reference stats."""
    if reference_profile is None:
        return {
            "available": False,
            "reason": "Training reference profile artifact is unavailable.",
            "status": "unavailable",
            "profile_info": None,
            "outside_training_range": [],
            "outside_iqr_fence": [],
            "extreme_deviations": [],
            "flagged_feature_count": 0,
            "limitations": [
                "Run `.venv-phase4/bin/python -m ml.advanced_eval` to build the training-only reference profile."
            ],
        }

    stats_map = reference_profile["features"]
    outside_range: list[dict[str, Any]] = []
    outside_iqr: list[dict[str, Any]] = []
    extreme_devs: list[dict[str, Any]] = []
    invalid_features: list[str] = []

    for feat, stats in stats_map.items():
        if feat not in features:
            invalid_features.append(feat)
            continue
        raw = features[feat]
        if isinstance(raw, bool) or not isinstance(raw, (int, float)) or not math.isfinite(float(raw)):
            invalid_features.append(feat)
            continue
        val = float(raw)
        fmin = float(stats["min"])
        fmax = float(stats["max"])
        q1 = float(stats["q1"])
        q3 = float(stats["q3"])
        iqr = float(stats["iqr"])
        is_constant = bool(stats.get("is_constant", False))
        zero_iqr = bool(stats.get("zero_iqr", iqr == 0.0))

        if val < fmin or val > fmax:
            outside_range.append(
                {
                    "feature": feat,
                    "value": val,
                    "training_min": fmin,
                    "training_max": fmax,
                    "direction": "below_min" if val < fmin else "above_max",
                }
            )

        if is_constant or zero_iqr:
            # Avoid collapsed zero-width Tukey fences; report only outside observed range.
            continue

        fence_low = float(stats["fence_low"])
        fence_high = float(stats["fence_high"])
        extreme_low = float(stats["extreme_low"])
        extreme_high = float(stats["extreme_high"])

        if val < extreme_low or val > extreme_high:
            extreme_devs.append(
                {
                    "feature": feat,
                    "value": val,
                    "q1": q1,
                    "q3": q3,
                    "iqr": iqr,
                    "extreme_low": extreme_low,
                    "extreme_high": extreme_high,
                    "direction": "below" if val < extreme_low else "above",
                }
            )
            outside_iqr.append(
                {
                    "feature": feat,
                    "value": val,
                    "fence_low": fence_low,
                    "fence_high": fence_high,
                    "direction": "below" if val < fence_low else "above",
                }
            )
        elif val < fence_low or val > fence_high:
            outside_iqr.append(
                {
                    "feature": feat,
                    "value": val,
                    "fence_low": fence_low,
                    "fence_high": fence_high,
                    "direction": "below" if val < fence_low else "above",
                }
            )

    flagged_names = {
        *(item["feature"] for item in outside_range),
        *(item["feature"] for item in outside_iqr),
        *(item["feature"] for item in extreme_devs),
    }

    if invalid_features:
        status = "invalid_features"
    elif outside_range or extreme_devs:
        status = "unusual"
    elif outside_iqr:
        status = "moderate_deviation"
    else:
        status = "within_reference"

    return {
        "available": True,
        "status": status,
        "profile_info": {
            "version": reference_profile.get("version"),
            "training_rows": reference_profile.get("training_rows"),
            "seed": reference_profile.get("seed"),
            "dataset_sha256": reference_profile.get("dataset_sha256"),
            "iqr_multiplier": IQR_MULTIPLIER,
            "extreme_iqr_multiplier": EXTREME_IQR_MULTIPLIER,
        },
        "invalid_features": invalid_features,
        "outside_training_range": outside_range,
        "outside_iqr_fence": outside_iqr,
        "extreme_deviations": extreme_devs,
        "flagged_feature_count": len(flagged_names),
        "flagged_features": sorted(flagged_names),
        "limitations": [
            "Checks each feature marginally against the 653-row training partition only; it is not multivariate out-of-distribution detection.",
            "An unusual feature value is not proof that a prediction is wrong, nor does an in-range value guarantee correctness.",
        ],
    }


def compute_disagreement(per_model_results: list[dict[str, Any]], threshold: float) -> dict[str, Any]:
    """Summarize agreement/disagreement across all allowlisted models at the same threshold."""
    evaluated = [m for m in per_model_results if m.get("available")]
    unavailable = [m for m in per_model_results if not m.get("available")]

    pos_count = sum(1 for m in evaluated if m["prediction"] == 1)
    neg_count = sum(1 for m in evaluated if m["prediction"] == 0)
    probs = [float(m["positive_probability"]) for m in evaluated]

    if not evaluated:
        agreement_status = "unavailable"
        unanimous = False
        mixed = False
    elif len(evaluated) == 1:
        agreement_status = "single_model"
        unanimous = True
        mixed = False
    elif pos_count == len(evaluated):
        agreement_status = "unanimous_positive"
        unanimous = True
        mixed = False
    elif neg_count == len(evaluated):
        agreement_status = "unanimous_negative"
        unanimous = True
        mixed = False
    else:
        agreement_status = "mixed"
        unanimous = False
        mixed = True

    prob_range = (
        {
            "min": round(min(probs), 6),
            "max": round(max(probs), 6),
            "spread": round(max(probs) - min(probs), 6),
        }
        if probs
        else None
    )

    return {
        "available": bool(evaluated),
        "threshold": threshold,
        "evaluated_count": len(evaluated),
        "unavailable_count": len(unavailable),
        "total_models": len(per_model_results),
        "positive_count": pos_count,
        "negative_count": neg_count,
        "agreement_status": agreement_status,
        "unanimous": unanimous,
        "mixed": mixed,
        "probability_range": prob_range,
        "per_model": per_model_results,
        "limitations": [
            "Model agreement does not establish correctness, and disagreement does not prove a specific model is wrong.",
            "Probabilities across different model families (tree, forest, linear, SVM Platt scaling, KNN) may not be equally calibrated.",
            "The selected model's prediction is never overridden by majority voting.",
        ],
    }


def compute_threshold_sensitivity(
    positive_probability: float,
    threshold: float,
    *,
    margin: float = DEFAULT_SENSITIVITY_MARGIN,
) -> dict[str, Any]:
    """Compute distance between model positive probability and classification threshold."""
    prob = float(positive_probability)
    thr = float(threshold)
    distance = abs(prob - thr)
    current_pred = 1 if prob >= thr else 0

    low_thr = max(0.0, thr - margin)
    high_thr = min(1.0, thr + margin)
    pred_at_low = 1 if prob >= low_thr else 0
    pred_at_high = 1 if prob >= high_thr else 0
    near_threshold = distance <= margin
    would_flip_within_margin = (pred_at_low != current_pred) or (pred_at_high != current_pred)

    return {
        "positive_probability": round(prob, 6),
        "threshold": thr,
        "distance": round(distance, 6),
        "sensitivity_margin": margin,
        "near_threshold": near_threshold,
        "would_flip_within_margin": would_flip_within_margin,
        "margin_window": {
            "low_threshold": round(low_thr, 4),
            "high_threshold": round(high_thr, 4),
            "prediction_at_low": pred_at_low,
            "prediction_at_high": pred_at_high,
        },
        "limitations": [
            f"The ±{margin:.2f} sensitivity margin is a transparent heuristic, not a statistically validated uncertainty estimate or calibrated confidence score.",
        ],
    }


def build_reliability_summary(
    distribution: dict[str, Any],
    disagreement: dict[str, Any],
    sensitivity: dict[str, Any],
) -> list[str]:
    """Return separate factual diagnostic statements without a composite percentage score."""
    messages: list[str] = []
    if distribution.get("available"):
        n_oor = len(distribution.get("outside_training_range", []))
        n_ext = len(distribution.get("extreme_deviations", []))
        n_iqr = len(distribution.get("outside_iqr_fence", []))
        if n_oor > 0:
            messages.append(
                f"{n_oor} {'feature falls' if n_oor == 1 else 'features fall'} outside the observed training min–max range."
            )
        if n_ext > 0:
            messages.append(
                f"{n_ext} {'feature exceeds' if n_ext == 1 else 'features exceed'} the 3×IQR extreme training reference fence."
            )
        elif n_iqr > 0 and n_oor == 0:
            messages.append(
                f"{n_iqr} {'feature falls' if n_iqr == 1 else 'features fall'} outside the 1.5×IQR training reference fence (within min–max)."
            )
        if n_oor == 0 and n_iqr == 0 and n_ext == 0:
            messages.append("No unusual marginal feature values detected against the 653-row training profile.")
    else:
        messages.append("Training-distribution diagnostic unavailable.")

    if disagreement.get("available"):
        if disagreement.get("mixed"):
            messages.append(
                f"Models disagree at threshold {disagreement['threshold']:.2f}: "
                f"{disagreement['positive_count']} Long Method vs. {disagreement['negative_count']} Non-smelly."
            )
        elif disagreement.get("unanimous") and disagreement.get("evaluated_count", 0) > 1:
            side = "Long Method" if disagreement["positive_count"] > 0 else "Non-smelly"
            messages.append(
                f"All {disagreement['evaluated_count']} available models agree ({side})."
            )
        if disagreement.get("unavailable_count", 0) > 0:
            messages.append(
                f"{disagreement['unavailable_count']} model(s) unavailable and excluded from agreement counts."
            )

    if sensitivity.get("would_flip_within_margin"):
        messages.append(
            f"Prediction is close to threshold {sensitivity['threshold']:.2f} "
            f"(distance {sensitivity['distance']:.4f} ≤ {sensitivity['sensitivity_margin']:.2f} heuristic margin); a small adjustment flips the label."
        )
    elif sensitivity.get("near_threshold"):
        messages.append(
            f"Probability sits within {sensitivity['sensitivity_margin']:.2f} of threshold {sensitivity['threshold']:.2f} (distance {sensitivity['distance']:.4f})."
        )

    return messages

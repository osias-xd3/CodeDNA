"""Part C tests: exact Decision Tree explanations, reliability diagnostics, and API integration."""
import json
import math

import joblib
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml import (
    DEFAULT_ARTIFACTS_DIR,
    DEFAULT_REFERENCE_PROFILE_PATH,
    DEFAULT_SENSITIVITY_MARGIN,
    ModelUnavailableError,
    check_training_distribution,
    compute_disagreement,
    compute_threshold_sensitivity,
    explain_offline_metrics,
    get_holdout_examples,
    get_reliability_diagnostics,
    load_reference_profile,
)
from ml.experiment_data import FEATURES, load_data, partitions

client = TestClient(app)


def _sample_row(csv_line_number: int) -> dict:
    return next(
        ex
        for ex in get_holdout_examples()["examples"]
        if ex["csv_line_number"] == csv_line_number
    )


# ---------------------------------------------------------------------------
# Explainable AI unit & API tests
# ---------------------------------------------------------------------------

def test_decision_tree_explanation_exact_path_and_leaf_match():
    row = _sample_row(19)
    res = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.50},
    )
    assert res.status_code == 200
    body = res.json()
    exp = body["explanation"]
    assert exp["available"] is True
    assert exp["model_id"] == "decision_tree"
    assert exp["method"] == "exact_sklearn_decision_path"
    assert exp["preprocessing_applied"] is False
    assert exp["path_length"] == len(exp["steps"]) >= 1
    assert exp["positive_probability"] == body["positive_probability"]
    assert exp["prediction"] == body["prediction"]
    assert exp["threshold"] == 0.50
    assert exp["leaf"]["positive_probability"] == body["positive_probability"]
    assert exp["leaf"]["n_node_samples"] > 0
    assert len(exp["global_feature_importance"]) == 19
    assert all(item["importance"] >= 0 for item in exp["global_feature_importance"])
    assert exp["limitations"]

    # Verify ordered links node_id -> next_node_id -> leaf.node_id
    for left, right in zip(exp["steps"], exp["steps"][1:], strict=False):
        assert left["next_node_id"] == right["node_id"]
    assert exp["steps"][-1]["next_node_id"] == exp["leaf"]["node_id"]


def test_explanation_updates_classification_across_thresholds_without_changing_splits():
    row = _sample_row(19)
    high = explain_offline_metrics(row["features"], model_id="decision_tree", threshold=0.50)
    low = explain_offline_metrics(row["features"], model_id="decision_tree", threshold=0.10)
    assert high["prediction"] == 0
    assert low["prediction"] == 1
    assert high["steps"] == low["steps"]
    assert high["leaf"] == low["leaf"]
    assert high["positive_probability"] == low["positive_probability"]


def test_non_decision_tree_models_never_receive_fake_path_explanations():
    row = _sample_row(219)
    for model_id in ("logistic_regression", "random_forest", "knn", "svm"):
        resp = client.post(
            "/api/evaluation/explain",
            json={"features": row["features"], "model_id": model_id},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["available"] is False
        assert body["model_id"] == model_id
        assert body["reference_explanation_supported"] is True
        assert body["steps"] == []
        assert body["leaf"] is None


def test_explain_rejects_invalid_features_and_handles_missing_artifact(tmp_path):
    valid = _sample_row(219)["features"]
    missing = dict(valid)
    missing.pop("scloc")
    assert (
        client.post("/api/evaluation/explain", json={"features": missing}).status_code == 422
    )
    with pytest.raises(ModelUnavailableError):
        explain_offline_metrics(valid, model_id="decision_tree", artifacts_dir=tmp_path / "nope")


# ---------------------------------------------------------------------------
# Prediction Reliability unit & API tests
# ---------------------------------------------------------------------------

def test_reference_profile_matches_training_partition_only():
    profile = load_reference_profile()
    assert profile is not None
    assert profile["scope"] == "training_partition_only"
    assert profile["training_rows"] == 653
    assert set(profile["features"]) == set(FEATURES)

    rows, _ = load_data()
    folds, _holdout = partitions(rows)
    train_ids = sorted(i for fold in folds for i in fold)
    loc_values = [rows[i][0][FEATURES.index("loc")] for i in train_ids]
    assert profile["features"]["loc"]["min"] == min(loc_values)
    assert profile["features"]["loc"]["max"] == max(loc_values)


def test_distribution_diagnostic_flags_extreme_fixture_not_normal():
    profile = load_reference_profile()
    normal = _sample_row(219)["features"]
    res_normal = check_training_distribution(normal, profile)
    assert res_normal["available"] is True
    assert res_normal["outside_training_range"] == []

    # Controlled perturbation fixture (NOT part of dataset!)
    extreme = {**normal, "loc": profile["features"]["loc"]["max"] + 500.0}
    res_ext = check_training_distribution(extreme, profile)
    assert res_ext["status"] == "unusual"
    assert any(item["feature"] == "loc" for item in res_ext["outside_training_range"])
    assert any(item["feature"] == "loc" for item in res_ext["extreme_deviations"])


def test_constant_and_zero_iqr_and_non_finite_features_handled_safely():
    synthetic_profile = {
        "version": "test",
        "training_rows": 10,
        "features": {
            "const_f": {
                "min": 5.0, "max": 5.0, "q1": 5.0, "median": 5.0, "q3": 5.0,
                "iqr": 0.0, "is_constant": True, "zero_iqr": True,
                "fence_low": 5.0, "fence_high": 5.0, "extreme_low": 5.0, "extreme_high": 5.0,
            }
        },
    }
    in_const = check_training_distribution({"const_f": 5.0}, synthetic_profile)
    assert in_const["status"] == "within_reference"
    assert in_const["outside_iqr_fence"] == []

    out_const = check_training_distribution({"const_f": 6.0}, synthetic_profile)
    assert len(out_const["outside_training_range"]) == 1
    assert out_const["outside_iqr_fence"] == []  # zero-IQR fence suppressed safely

    bad_val = check_training_distribution({"const_f": float("nan")}, synthetic_profile)
    assert bad_val["status"] == "invalid_features"
    assert "const_f" in bad_val["invalid_features"]


def test_disagreement_calculation_and_partial_availability():
    mixed_models = [
        {"id": "a", "available": True, "positive_probability": 0.8, "prediction": 1},
        {"id": "b", "available": True, "positive_probability": 0.2, "prediction": 0},
        {"id": "c", "available": False, "positive_probability": None, "prediction": None},
    ]
    res = compute_disagreement(mixed_models, threshold=0.5)
    assert res["evaluated_count"] == 2
    assert res["unavailable_count"] == 1
    assert res["positive_count"] == 1
    assert res["negative_count"] == 1
    assert res["mixed"] is True
    assert res["unanimous"] is False
    assert res["probability_range"] == {"min": 0.2, "max": 0.8, "spread": 0.6}


def test_threshold_sensitivity_boundaries_and_flip():
    near = compute_threshold_sensitivity(0.52, 0.50, margin=DEFAULT_SENSITIVITY_MARGIN)
    assert near["near_threshold"] is True
    assert near["would_flip_within_margin"] is True
    assert near["distance"] == pytest.approx(0.02)

    far = compute_threshold_sensitivity(0.95, 0.50, margin=DEFAULT_SENSITIVITY_MARGIN)
    assert far["near_threshold"] is False
    assert far["would_flip_within_margin"] is False

    at_zero = compute_threshold_sensitivity(0.0, 0.0, margin=0.05)
    assert at_zero["margin_window"]["low_threshold"] == 0.0
    assert at_zero["near_threshold"] is True

    at_one = compute_threshold_sensitivity(1.0, 1.0, margin=0.05)
    assert at_one["margin_window"]["high_threshold"] == 1.0
    assert at_one["near_threshold"] is True


def test_reliability_endpoint_and_predict_bundle_no_composite_score():
    row = _sample_row(19)
    resp = client.post(
        "/api/evaluation/reliability",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.15},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["available"] is True
    assert body["distribution"]["available"] is True
    assert body["disagreement"]["mixed"] is True  # line 19 genuinely splits the 5 models!
    assert body["disagreement"]["evaluated_count"] == 5
    # Distance |1/7 - 0.15| ≈ 0.007143 <= 0.05 heuristic margin
    assert body["threshold_sensitivity"]["would_flip_within_margin"] is True
    assert "reliability_score" not in body
    assert "confidence_score" not in body

    ref_resp = client.get("/api/evaluation/reference-profile")
    assert ref_resp.status_code == 200
    assert ref_resp.json()["available"] is True
    assert ref_resp.json()["training_rows"] == 653


def test_partial_model_availability_in_reliability_bundle(tmp_path):
    schema = json.loads((DEFAULT_ARTIFACTS_DIR / "feature_schema.json").read_text(encoding="utf-8"))
    models_dir = tmp_path / "models"
    models_dir.mkdir()
    dt = joblib.load(DEFAULT_ARTIFACTS_DIR / "models" / "decision_tree.joblib")
    joblib.dump(dt, models_dir / "decision_tree.joblib")
    (tmp_path / "feature_schema.json").write_text(json.dumps(schema), encoding="utf-8")
    (tmp_path / "model_metadata.json").write_text(
        json.dumps(
            {
                "status": "trained",
                "selected": "decision_tree",
                "scope": "offline_table_only",
                "live_validated": False,
                "saved_models": {"decision_tree": "models/decision_tree.joblib"},
            }
        ),
        encoding="utf-8",
    )
    row = _sample_row(219)
    res = get_reliability_diagnostics(
        row["features"],
        model_id="decision_tree",
        threshold=0.5,
        artifacts_dir=tmp_path,
        reference_profile_path=DEFAULT_REFERENCE_PROFILE_PATH,
    )
    assert res["disagreement"]["evaluated_count"] == 1
    assert res["disagreement"]["unavailable_count"] == 4


def test_part_c_artifacts_exist_and_live_safety_gate_preserved():
    adv = DEFAULT_ARTIFACTS_DIR / "advanced_features"
    for fname in (
        "training_reference_profile.json",
        "explainability_evaluation.json",
        "explanation_examples.json",
        "reliability_evaluation.json",
        "reliability_comparison.csv",
        "decision_path_example.png",
        "model_agreement_vs_error.png",
        "diagnostic_flagged_vs_unflagged.png",
    ):
        assert (adv / fname).exists(), f"Missing advanced feature artifact: {fname}"

    exp_eval = json.loads((adv / "explainability_evaluation.json").read_text(encoding="utf-8"))
    assert exp_eval["evaluated_records"] == 163
    assert exp_eval["path_fidelity_rate"] == 1.0
    assert exp_eval["leaf_match_rate"] == 1.0
    assert exp_eval["classification_match_rate"] == 1.0
    assert exp_eval["max_probability_reconstruction_error"] < 1e-5
    assert math.isfinite(exp_eval["path_length_stats"]["mean"])

    # Live inference remains blocked
    an_resp = client.post("/api/analyze", json={"code": "def f():\n    return 1\n"})
    assert an_resp.status_code == 200
    assert an_resp.json()["live_predictions_available"] is False

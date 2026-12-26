"""Part B tests: multi-model inference, threshold controls, validation, and safety gate."""
import json

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.ml import (
    DEFAULT_ARTIFACTS_DIR,
    DEFAULT_MODEL,
    SUPPORTED_MODELS,
    ModelUnavailableError,
    get_evaluation,
    get_holdout_examples,
    list_models,
    predict_offline_metrics,
)

client = TestClient(app)


def _sample_row(csv_line_number: int) -> dict:
    examples = get_holdout_examples()["examples"]
    return next(ex for ex in examples if ex["csv_line_number"] == csv_line_number)


def test_models_endpoint_lists_all_five_saved_pipelines():
    resp = client.get("/api/evaluation/models")
    assert resp.status_code == 200
    body = resp.json()
    assert body["default_model"] == DEFAULT_MODEL
    assert body["default_threshold"] == 0.5
    assert body["live_validated"] is False
    assert body["live_predictions_available"] is False
    assert body["holdout_reused"] is True
    ids = [m["id"] for m in body["models"]]
    assert tuple(ids) == SUPPORTED_MODELS
    for model in body["models"]:
        assert model["available"] is True
        assert model["reason"] is None
        assert model["cv_summary"] is not None
        assert model["test_summary"] is not None
        assert model["is_default"] is (model["id"] == "decision_tree")


def test_evaluation_endpoint_includes_models_and_holdout_reuse():
    resp = client.get("/api/evaluation")
    assert resp.status_code == 200
    body = resp.json()
    assert body["default_model"] == "decision_tree"
    assert body["default_threshold"] == 0.5
    assert body["holdout_reused"] is True
    assert len(body["models"]) == 5


@pytest.mark.parametrize("model_id", SUPPORTED_MODELS)
def test_predict_supports_all_five_real_models(model_id):
    row = _sample_row(219)
    resp = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": model_id},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["model_id"] == model_id
    assert body["selected_model"] == model_id
    assert body["default_model"] == "decision_tree"
    assert body["threshold"] == 0.5
    assert body["prediction_available"] is True
    assert body["live_validated"] is False
    assert body["live_predictions_available"] is False
    assert body["prediction"] in (0, 1)
    assert body["label"] == ("Long Method" if body["prediction"] == 1 else "Non-smelly")
    assert 0.0 <= body["positive_probability"] <= 1.0
    assert abs(sum(body["probabilities"].values()) - 1.0) < 1e-4
    assert body["warnings"]


def test_default_behavior_when_model_and_threshold_omitted():
    row = _sample_row(19)
    omitted = client.post("/api/evaluation/predict", json={"features": row["features"]}).json()
    explicit = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.5},
    ).json()
    assert omitted == explicit
    assert omitted["model_id"] == "decision_tree"
    assert omitted["threshold"] == 0.5


def test_threshold_changes_classification_without_changing_probability():
    # CSV line 19: Decision Tree returns positive_probability = 1/7 ≈ 0.142857
    row = _sample_row(19)
    base = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.50},
    ).json()
    prob_pos = base["positive_probability"]
    assert prob_pos == pytest.approx(1 / 7, abs=1e-5)
    assert base["prediction"] == 0

    # Threshold below probability -> Long Method (1), identical probability
    low = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.10},
    ).json()
    assert low["prediction"] == 1
    assert low["label"] == "Long Method"
    assert low["positive_probability"] == base["positive_probability"]
    assert low["probabilities"] == base["probabilities"]

    # Threshold exactly at raw probability (1/7) -> Long Method (1) via >= rule
    exact = predict_offline_metrics(
        row["features"], model_id="decision_tree", threshold=1 / 7
    )
    assert exact["prediction"] == 1
    assert exact["positive_probability"] == base["positive_probability"]

    # Threshold slightly above probability -> Non-smelly (0)
    above = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.15},
    ).json()
    assert above["prediction"] == 0
    assert above["positive_probability"] == base["positive_probability"]

    # Boundaries 0.0 and 1.0
    zero_t = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 0.0},
    ).json()
    assert zero_t["prediction"] == 1
    one_t = client.post(
        "/api/evaluation/predict",
        json={"features": row["features"], "model_id": "decision_tree", "threshold": 1.0},
    ).json()
    assert one_t["prediction"] == 0


@pytest.mark.parametrize("bad_model", ["unknown", "../model", "models/svm.joblib", "", "DECISION_TREE"])
def test_invalid_model_id_rejected_422(bad_model):
    row = _sample_row(219)
    assert (
        client.post(
            "/api/evaluation/predict",
            json={"features": row["features"], "model_id": bad_model},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/analyze",
            json={"code": "def f():\n    return 1\n", "model_id": bad_model},
        ).status_code
        == 422
    )


@pytest.mark.parametrize("bad_threshold", [-0.01, 1.01, True, False, "0.5"])
def test_invalid_threshold_rejected_422(bad_threshold):
    row = _sample_row(219)
    assert (
        client.post(
            "/api/evaluation/predict",
            json={"features": row["features"], "threshold": bad_threshold},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/analyze",
            json={"code": "def f():\n    return 1\n", "threshold": bad_threshold},
        ).status_code
        == 422
    )


@pytest.mark.parametrize("non_finite", [float("nan"), float("inf"), float("-inf")])
def test_non_finite_threshold_rejected_by_helper(non_finite):
    row = _sample_row(219)
    with pytest.raises(ValueError, match="finite"):
        predict_offline_metrics(row["features"], threshold=non_finite)


def test_corrupted_and_missing_model_artifacts_handled_gracefully(tmp_path):
    schema = json.loads((DEFAULT_ARTIFACTS_DIR / "feature_schema.json").read_text(encoding="utf-8"))
    models_dir = tmp_path / "models"
    models_dir.mkdir()
    (tmp_path / "feature_schema.json").write_text(json.dumps(schema), encoding="utf-8")
    (tmp_path / "model_metadata.json").write_text(
        json.dumps(
            {
                "status": "trained",
                "selected": "decision_tree",
                "scope": "offline_table_only",
                "live_validated": False,
                "saved_models": {"svm": "models/svm.joblib"},
            }
        ),
        encoding="utf-8",
    )
    # Corrupted joblib file for svm
    (models_dir / "svm.joblib").write_bytes(b"not-a-valid-joblib-archive")

    row = _sample_row(219)
    with pytest.raises(ModelUnavailableError, match="Failed to load"):
        predict_offline_metrics(row["features"], model_id="svm", artifacts_dir=tmp_path)

    # Missing knn artifact
    status = list_models(artifacts_dir=tmp_path)
    by_id = {m["id"]: m for m in status["models"]}
    assert by_id["knn"]["available"] is False
    assert "missing" in by_id["knn"]["reason"].lower()

    # Path traversal in metadata is refused
    (tmp_path / "model_metadata.json").write_text(
        json.dumps(
            {
                "status": "trained",
                "selected": "decision_tree",
                "saved_models": {"knn": "../../secret.joblib"},
            }
        ),
        encoding="utf-8",
    )
    assert list_models(artifacts_dir=tmp_path)["models"][3]["available"] is False


class _ReversedClassesModel:
    """Fake top-level picklable test helper with reversed class ordering [1, 0]."""

    classes_ = np.array([1, 0])

    def predict_proba(self, frame):
        return np.array([[0.82, 0.18]])


def test_positive_class_uses_classes_order_not_index_one(tmp_path):
    schema = json.loads((DEFAULT_ARTIFACTS_DIR / "feature_schema.json").read_text(encoding="utf-8"))
    models_dir = tmp_path / "models"
    models_dir.mkdir()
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
    joblib.dump(_ReversedClassesModel(), models_dir / "decision_tree.joblib")

    row = _sample_row(219)
    res = predict_offline_metrics(
        row["features"], model_id="decision_tree", threshold=0.80, artifacts_dir=tmp_path
    )
    assert res["positive_probability"] == pytest.approx(0.82)
    assert res["probabilities"] == {"1": 0.82, "0": 0.18}
    assert res["prediction"] == 1


def test_analyze_accepts_model_and_threshold_while_preserving_safety_gate():
    resp = client.post(
        "/api/analyze",
        json={
            "code": "def greet(name):\n    return f'hi {name}'\n",
            "model_id": "svm",
            "threshold": 0.35,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["health_score"] == 100
    assert body["live_predictions_available"] is False
    assert body["predictions"] == []
    assert body["ml_config"]["model_id"] == "svm"
    assert body["ml_config"]["display_name"] == "Support Vector Machine"
    assert body["ml_config"]["threshold"] == 0.35
    assert body["ml_config"]["default_model"] == "decision_tree"
    assert body["ml_config"]["model_available"] is True

    # Invalid syntax still returns 200 invalid with ml_config preserved
    bad = client.post(
        "/api/analyze",
        json={"code": "def broken(:\n    pass\n", "model_id": "knn", "threshold": 0.7},
    )
    assert bad.status_code == 200
    assert bad.json()["status"] == "invalid"
    assert bad.json()["ml_config"]["model_id"] == "knn"
    assert bad.json()["live_predictions_available"] is False


def test_get_evaluation_missing_dir_keeps_safety_flags(tmp_path):
    res = get_evaluation(artifacts_dir=tmp_path / "absent")
    assert res["available"] is False
    assert res["live_validated"] is False
    assert res["live_predictions_available"] is False
    assert len(res["models"]) == 5
    assert all(not m["available"] for m in res["models"])

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.analysis import adapters, engine
from app.main import app
from app.ml import (
    ModelUnavailableError,
    get_evaluation,
    get_holdout_examples,
    get_model_status,
    predict_offline_metrics,
)

EXAMPLES = Path(__file__).resolve().parents[2] / "examples/static"
client = TestClient(app)


def example(name: str) -> str:
    return (EXAMPLES / name).read_text(encoding="utf-8")


def test_analyze_clean_and_filename_sanitized():
    response = client.post(
        "/api/analyze",
        json={"code": example("clean.py"), "filename": "../../dir/clean.py"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["health_score"] == 100
    assert body["filename"] == "clean.py"
    assert body["recommendations"] == []
    assert body["live_predictions_available"] is False
    assert body["model_status"]["live_validated"] is False
    assert body["predictions"] == []


def test_analyze_redundant_recommendations():
    response = client.post("/api/analyze", json={"code": example("redundant.py")})
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["health_score"] == 70
    recs = {r["rule_id"]: r for r in body["recommendations"]}
    assert set(recs) == {"F401", "F841", "SIM103", "C419", "DNA001"}
    assert recs["F401"]["lines"] == [1]
    assert recs["DNA001"]["severity"] == "medium"
    assert recs["DNA001"]["lines"] == [14]


def test_analyze_complex_and_no_functions():
    complex_resp = client.post("/api/analyze", json={"code": example("complex.py")})
    assert complex_resp.status_code == 200
    assert complex_resp.json()["health_score"] == 80
    assert [r["rule_id"] for r in complex_resp.json()["recommendations"]] == ["DNA002"]

    empty_fn_resp = client.post("/api/analyze", json={"code": "x = 1\ny = x + 2\n"})
    assert empty_fn_resp.status_code == 200
    body = empty_fn_resp.json()
    assert body["status"] == "ok"
    assert body["functions"] == []
    assert body["predictions"] == []


def test_analyze_invalid_syntax_returns_located_diagnostic():
    response = client.post("/api/analyze", json={"code": example("invalid.py.txt")})
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "invalid"
    assert body["health_score"] is None
    assert body["findings"][0]["rule_id"] == "PY-SYNTAX"
    assert body["findings"][0]["start_line"] == 1
    assert body["recommendations"][0]["rule_id"] == "PY-SYNTAX"


def test_analyze_rejects_empty_and_oversized_input():
    assert client.post("/api/analyze", json={"code": "   \n"}).status_code == 422
    assert client.post("/api/analyze", json={"code": "pass\n" * 5001}).status_code == 422


def test_analyze_partial_when_ruff_fails(monkeypatch):
    def fail_lint(_source):
        raise adapters.ToolFailure("Ruff exceeded its five-second timeout.")

    monkeypatch.setattr(engine, "lint", fail_lint)
    response = client.post("/api/analyze", json={"code": "def f():\n    return 1\n    pass\n"})
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "partial"
    assert body["health_score"] is None
    assert "timeout" in body["tool_errors"]["ruff"]
    assert body["findings"][0]["rule_id"] == "DNA001"


def test_analyze_succeeds_when_ml_artifacts_missing(tmp_path, monkeypatch):
    from app.api import routes

    monkeypatch.setattr(
        routes,
        "get_model_status",
        lambda: get_model_status(artifacts_dir=tmp_path / "missing"),
    )
    response = client.post("/api/analyze", json={"code": example("clean.py")})
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["health_score"] == 100
    assert body["model_status"]["status"] == "unavailable"
    assert body["live_predictions_available"] is False
    assert body["predictions"] == []


def test_analyze_never_executes_submitted_code(tmp_path):
    marker = tmp_path / "executed"
    code = f"from pathlib import Path\nPath({str(marker)!r}).write_text('ran')\n"
    response = client.post("/api/analyze", json={"code": code})
    assert response.status_code == 200
    assert not marker.exists()


def test_compare_deltas_and_function_matching():
    before = "def work(a, b):\n    if a:\n        return 1\n        pass\n    return b\n"
    after = "def work(a, b):\n    return 1 if a else b\n\ndef helper():\n    return 0\n"
    response = client.post("/api/compare", json={"before": before, "after": after})
    assert response.status_code == 200
    body = response.json()
    assert body["deltas"]["health_score"] == 10
    assert body["deltas"]["finding_count"] == -1
    assert body["deltas"]["function_count"] == 1
    assert body["deltas"]["severity_counts"] == {"low": 0, "medium": -1, "high": 0}
    comp = body["function_comparison"]
    assert [m["name"] for m in comp["matched"]] == ["work"]
    assert comp["matched"][0]["delta"]["line_span"] == -3
    assert [f["name"] for f in comp["added"]] == ["helper"]
    assert comp["removed"] == []
    assert comp["ambiguous"] == []
    assert "behavioral equivalence" in body["note"]


def test_compare_discloses_ambiguous_names_and_removed():
    before = "def dup():\n    return 1\n\ndef dup():\n    return 2\n\ndef gone():\n    return 3\n"
    after = "def dup():\n    return 1\n"
    response = client.post("/api/compare", json={"before": before, "after": after})
    assert response.status_code == 200
    comp = response.json()["function_comparison"]
    assert [a["name"] for a in comp["ambiguous"]] == ["dup"]
    assert comp["ambiguous"][0]["before_count"] == 2
    assert comp["ambiguous"][0]["after_count"] == 1
    assert [r["name"] for r in comp["removed"]] == ["gone"]
    assert comp["matched"] == []


def test_compare_invalid_syntax_and_empty_validation():
    invalid_resp = client.post(
        "/api/compare",
        json={"before": example("invalid.py.txt"), "after": example("clean.py")},
    )
    assert invalid_resp.status_code == 200
    body = invalid_resp.json()
    assert body["deltas"]["health_score"] is None
    assert body["deltas"]["severity_counts"] is None
    assert body["function_comparison"]["matched"] == []

    empty_before = client.post("/api/compare", json={"before": "", "after": example("clean.py")})
    assert empty_before.status_code == 422
    assert "before:" in empty_before.json()["detail"]

    empty_after = client.post("/api/compare", json={"before": example("clean.py"), "after": "  "})
    assert empty_after.status_code == 422
    assert "after:" in empty_after.json()["detail"]


def test_evaluation_endpoint_reports_real_offline_artifacts():
    response = client.get("/api/evaluation")
    assert response.status_code == 200
    body = response.json()
    assert body["artifacts_directory"] == "ml/artifacts"
    assert body["available"] is True
    assert body["status"] == "offline_table_only"
    assert body["training_status"] == "trained"
    assert body["selected_model"] == "decision_tree"
    assert body["live_validated"] is False
    assert body["live_predictions_available"] is False
    assert body["dataset"]["unique_records"] == 816
    assert body["dataset"]["train_size"] == 653
    assert body["dataset"]["test_size"] == 163
    assert set(body["test"]) == {
        "majority",
        "loc_50",
        "logistic_regression",
        "decision_tree",
        "random_forest",
        "knn",
        "svm",
    }
    for metrics in body["test"].values():
        matrix = metrics["confusion_matrix"]
        assert sum(sum(row) for row in matrix) == 163


def test_evaluation_missing_and_baseline_states(tmp_path):
    missing = get_evaluation(artifacts_dir=tmp_path / "nope")
    assert missing["available"] is False
    assert missing["status"] == "unavailable"
    assert missing["live_predictions_available"] is False
    assert missing["test"] is None

    baseline_dir = tmp_path / "baseline"
    baseline_dir.mkdir()
    (baseline_dir / "model_metadata.json").write_text(
        json.dumps({"status": "unavailable", "reason": "No sklearn", "scope": "offline_table_only"}),
        encoding="utf-8",
    )
    (baseline_dir / "metrics.json").write_text(
        json.dumps({"status": "baseline_cv_only", "positive_label": 1, "cv": {}, "test": None}),
        encoding="utf-8",
    )
    baseline = get_evaluation(artifacts_dir=baseline_dir)
    assert baseline["available"] is False
    assert baseline["status"] == "baseline_cv_only"
    assert baseline["test"] is None

    missing_joblib_dir = tmp_path / "no_joblib"
    missing_joblib_dir.mkdir()
    (missing_joblib_dir / "model_metadata.json").write_text(
        json.dumps(
            {
                "status": "trained",
                "scope": "offline_table_only",
                "live_validated": False,
                "selected": "decision_tree",
            }
        ),
        encoding="utf-8",
    )
    (missing_joblib_dir / "metrics.json").write_text(
        json.dumps({"positive_label": 1, "cv": {}, "test": {"decision_tree": {}}}),
        encoding="utf-8",
    )
    no_joblib = get_evaluation(artifacts_dir=missing_joblib_dir)
    assert no_joblib["available"] is False
    assert no_joblib["offline_model_available"] is False
    assert no_joblib["training_status"] == "missing_artifact"


def test_evaluation_examples_and_offline_predict():
    examples_resp = client.get("/api/evaluation/examples")
    assert examples_resp.status_code == 200
    payload = examples_resp.json()
    assert payload["available"] is True
    assert payload["scope"] == "offline_table_only"
    assert payload["demo_label"] == "Metric-based ML classification demonstration."
    assert payload["live_validated"] is False
    assert payload["live_predictions_available"] is False
    assert payload["license"] == "CC BY 4.0"
    assert len(payload["examples"]) == 6
    assert [ex["label"] for ex in payload["examples"]] == [0, 0, 0, 1, 1, 1]

    first = payload["examples"][0]
    pred_resp = client.post("/api/evaluation/predict", json={"features": first["features"]})
    assert pred_resp.status_code == 200
    body = pred_resp.json()
    assert body["prediction"] == 0
    assert body["label"] == "Non-smelly"
    assert body["selected_model"] == "decision_tree"
    assert body["scope"] == "offline_table_only"
    assert body["demo_label"] == "Metric-based ML classification demonstration."
    assert body["live_validated"] is False
    assert body["live_predictions_available"] is False
    assert abs(sum(body["probabilities"].values()) - 1.0) < 1e-5

    # Reversed dict key order must produce identical output
    reversed_features = dict(reversed(list(first["features"].items())))
    rev_resp = client.post("/api/evaluation/predict", json={"features": reversed_features})
    assert rev_resp.status_code == 200
    assert rev_resp.json()["prediction"] == body["prediction"]
    assert rev_resp.json()["probabilities"] == body["probabilities"]

    # Confirm the real false negative in the un-cherry-picked holdout sample (CSV line 19)
    line19 = next(ex for ex in payload["examples"] if ex["csv_line_number"] == 19)
    assert line19["label"] == 1
    fn_resp = client.post("/api/evaluation/predict", json={"features": line19["features"]})
    assert fn_resp.status_code == 200
    assert fn_resp.json()["prediction"] == 0


def test_offline_predict_validation_and_unavailable(tmp_path, monkeypatch):
    valid = get_holdout_examples()["examples"][0]["features"]

    missing_key = dict(valid)
    missing_key.pop("loc")
    assert client.post("/api/evaluation/predict", json={"features": missing_key}).status_code == 422

    extra_key = {**valid, "cyclomatic_complexity": 3.0}
    assert client.post("/api/evaluation/predict", json={"features": extra_key}).status_code == 422

    bad_bool = {**valid, "loc": True}
    assert client.post("/api/evaluation/predict", json={"features": bad_bool}).status_code == 422

    # Direct helper check for missing artifact & missing examples
    missing_ex = get_holdout_examples(artifacts_dir=tmp_path / "missing")
    assert missing_ex["available"] is False
    assert missing_ex["examples"] == []

    try:
        predict_offline_metrics(valid, artifacts_dir=tmp_path / "missing")
    except ModelUnavailableError:
        pass
    else:  # pragma: no cover
        raise AssertionError("Expected ModelUnavailableError")

    # HTTP 503 when artifact unavailable
    from app.api import routes

    def _fail(_features, **_kwargs):
        raise ModelUnavailableError("Artifact missing.")

    monkeypatch.setattr(routes, "predict_offline_metrics", _fail)
    assert client.post("/api/evaluation/predict", json={"features": valid}).status_code == 503


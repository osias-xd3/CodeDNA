"""Checks for Phase 9 saved model pipelines, metadata disclosures, and EDA artifacts."""
import json
import unittest
from pathlib import Path

import joblib
import pandas as pd

from ml.experiment_data import FEATURES, load_data, partitions, scores

ROOT = Path(__file__).resolve().parents[2]
ARTIFACTS = ROOT / "ml" / "artifacts"
MODELS_DIR = ARTIFACTS / "models"
EDA_DIR = ARTIFACTS / "eda"
EXPECTED_MODELS = ("logistic_regression", "decision_tree", "random_forest", "knn", "svm")
EXPECTED_EDA_CHARTS = (
    "01_class_distribution.png",
    "02_loc_distribution.png",
    "03_correlation_heatmap.png",
    "04_loc_by_class.png",
    "05_volume_vs_difficulty.png",
    "06_feature_target_correlation.png",
    "07_lloc_vs_bugs_by_class.png",
)


class SavedModelsAndEdaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.metadata = json.loads((ARTIFACTS / "model_metadata.json").read_text(encoding="utf-8"))
        cls.metrics = json.loads((ARTIFACTS / "metrics.json").read_text(encoding="utf-8"))
        rows, _ = load_data()
        _folds, holdout = partitions(rows)
        cls.X_test = pd.DataFrame([rows[i][0] for i in holdout], columns=FEATURES)
        cls.y_test = [rows[i][1] for i in holdout]

    def test_all_five_pipelines_saved_and_replay_exact_holdout_metrics(self):
        self.assertEqual(set(self.metadata["saved_models"]), set(EXPECTED_MODELS))
        for name in EXPECTED_MODELS:
            rel_path = self.metadata["saved_models"][name]
            model_path = ARTIFACTS / rel_path
            self.assertTrue(model_path.exists(), f"Missing saved model: {model_path}")
            pipeline = joblib.load(model_path)
            preds = pipeline.predict(self.X_test).tolist()
            replayed = scores(self.y_test, preds)
            self.assertEqual(replayed, self.metrics["test"][name], f"Metric mismatch for {name}")
            self.assertIn(name, self.metrics["cv"])
            self.assertEqual(len(self.metrics["cv"][name]["folds"]), 5)

    def test_root_model_matches_saved_decision_tree(self):
        root_model = joblib.load(ARTIFACTS / "model.joblib")
        dt_model = joblib.load(MODELS_DIR / "decision_tree.joblib")
        self.assertEqual(
            root_model.predict(self.X_test).tolist(),
            dt_model.predict(self.X_test).tolist(),
        )
        self.assertEqual(
            root_model.predict_proba(self.X_test).tolist(),
            dt_model.predict_proba(self.X_test).tolist(),
        )

    def test_compliance_metadata_disclosures(self):
        self.assertIs(self.metadata["live_validated"], False)
        self.assertIs(self.metadata["holdout_reused"], True)
        self.assertIs(self.metrics["holdout_reused"], True)
        self.assertEqual(self.metadata["selected"], "decision_tree")
        self.assertEqual(self.metadata["cv_winner"], "decision_tree")
        self.assertIn("holdout_reuse_note", self.metadata)
        self.assertTrue(
            set(self.metadata["test_csv_line_numbers"]).isdisjoint(
                i for fold in self.metadata["train_validation_folds_csv_line_numbers"] for i in fold
            )
        )

    def test_eda_artifacts_exist_and_use_training_partition_only(self):
        facts = json.loads((EDA_DIR / "eda_facts.json").read_text(encoding="utf-8"))
        self.assertEqual(facts["training_rows"], 653)
        for chart in EXPECTED_EDA_CHARTS:
            chart_path = EDA_DIR / chart
            self.assertTrue(chart_path.exists(), f"Missing EDA chart: {chart_path}")
            self.assertGreater(chart_path.stat().st_size, 10_000)
        self.assertTrue((EDA_DIR / "training_summary.csv").exists())
        self.assertTrue((ARTIFACTS / "confusion_matrices.png").exists())
        self.assertTrue((ARTIFACTS / "cv_folds.png").exists())

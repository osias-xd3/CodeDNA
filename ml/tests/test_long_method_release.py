"""Checks on the published feature table. Run from a checkout with the official CSV."""
import csv
import hashlib
import json
import math
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSV = ROOT / "data/raw/Python_LongMethodSmell_Dataset.csv"


class LongMethodReleaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with CSV.open(newline="", encoding="ascii") as stream:
            reader = csv.DictReader(stream)
            cls.columns = reader.fieldnames
            cls.rows = list(reader)

    def test_official_release_and_target(self):
        schema = json.loads((ROOT / "ml/feature_schema.json").read_text())
        self.assertEqual(hashlib.sha256(CSV.read_bytes()).hexdigest(), schema["dataset_sha256"])
        target = schema["target_column_verbatim"]
        self.assertEqual(self.columns[-1], target)
        self.assertEqual(Counter(r[target] for r in self.rows), {"1": 209, "0": 685})

    def test_numeric_features_and_duplicate_vectors(self):
        features = self.columns[:-1]
        self.assertEqual(len(features), 19)
        vectors = [tuple(float(row[k]) for k in features) for row in self.rows]
        self.assertTrue(all(math.isfinite(value) for v in vectors for value in v))
        self.assertEqual(len(set(vectors)), 816)
        labeled = set(zip(vectors, (r[self.columns[-1]] for r in self.rows)))
        self.assertEqual(len(labeled), len(set(vectors)))

    def test_raw_line_accounting(self):
        for row in self.rows:
            components = ("scloc", "single_comments", "multi_comments", "blanks")
            self.assertEqual(int(row["loc"]), sum(int(row[k]) for k in components))

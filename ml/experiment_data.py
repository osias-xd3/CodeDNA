"""Verified table, deterministic partitions and binary metrics for the offline experiment."""
import csv
import hashlib
import json
import math
import random
from collections import Counter
from pathlib import Path

ML = Path(__file__).resolve().parent
DATA = ML.parent / "data/raw/Python_LongMethodSmell_Dataset.csv"
SEED = 42
OFFLINE = json.loads((ML / "offline_schema.json").read_text())
RELEASE = json.loads((ML / "feature_schema.json").read_text())
FEATURES = OFFLINE["ordered_features"]


def load_data():
    if hashlib.sha256(DATA.read_bytes()).hexdigest() != RELEASE["dataset_sha256"]:
        raise ValueError("Dataset digest differs from verified release")
    rows = {}
    seen = {}
    removed = 0
    with DATA.open(newline="", encoding="ascii") as stream:
        reader = csv.DictReader(stream)
        target = RELEASE["target_column_verbatim"]
        if reader.fieldnames != [*FEATURES, target]:
            raise ValueError("Unexpected column names or ordering")
        for line, record in enumerate(reader, start=2):
            vector = tuple(float(record[name]) for name in FEATURES)
            label = int(record[target])
            if label not in (0, 1) or not all(map(math.isfinite, vector)):
                raise ValueError(f"Invalid measurement or label on line {line}")
            if vector in seen:
                if seen[vector] != label:
                    raise ValueError(f"Conflicting labels on line {line}")
                removed += 1
                continue
            seen[vector] = label
            rows[line] = (vector, label)
    return rows, removed


def partitions(rows):
    """Shuffle within class, hold out 20% per class (nearest integer), rotate fold allocation."""
    rng = random.Random(SEED)
    holdout = []
    folds = [[] for _ in range(5)]
    offset = 0
    for label in (0, 1):
        ids = [i for i, (_, y) in rows.items() if y == label]
        rng.shuffle(ids)
        n_test = round(len(ids) * 0.2)
        holdout.extend(ids[:n_test])
        remaining = ids[n_test:]
        if len(remaining) < len(folds):
            raise ValueError("Insufficient class support for five training folds")
        for j, i in enumerate(remaining):
            folds[(offset + j) % len(folds)].append(i)
        offset = (offset + len(remaining)) % len(folds)
    for ids in [holdout, *folds]:
        rng.shuffle(ids)
    return folds, holdout


def scores(truth, predicted):
    """Rows are actual 0/1, columns predicted 0/1. Undefined ratios use zero."""
    counts = Counter(zip(truth, predicted, strict=True))
    tn, fp, fn, tp = (counts[k] for k in ((0, 0), (0, 1), (1, 0), (1, 1)))
    denominator = math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
    return {
        "accuracy": (tp + tn) / counts.total(),
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "recall": tp / (tp + fn) if tp + fn else 0.0,
        "f1": 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 0.0,
        "mcc": (tp * tn - fp * fn) / denominator if denominator else 0.0,
        "confusion_matrix": [[tn, fp], [fn, tp]],
    }

"""Reproducible Part C evaluation script: training profile, XAI fidelity, and reliability stats.

Run from repository root:
    .venv-phase4/bin/python -m ml.advanced_eval

Generates artifacts under ml/artifacts/advanced_features/:
- training_reference_profile.json   (STRICTLY 653-row training partition only)
- explainability_evaluation.json    (fidelity audit on 163 reused holdout rows)
- explanation_examples.json         (3 genuine evaluated examples: TP, TN, misclassified)
- reliability_evaluation.json       (descriptive subgroup audit on 163 reused holdout rows)
- reliability_comparison.csv        (tabular subgroup comparison)
- decision_path_example.png
- model_agreement_vs_error.png
- diagnostic_flagged_vs_unflagged.png
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(ROOT / "backend"))

from app.ml.explain import explain_decision_tree
from app.ml.reliability import (
    DEFAULT_SENSITIVITY_MARGIN,
    EXTREME_IQR_MULTIPLIER,
    IQR_MULTIPLIER,
    check_training_distribution,
    compute_disagreement,
    compute_threshold_sensitivity,
)
from ml.experiment_data import FEATURES, ML, RELEASE, SEED, load_data, partitions

OUT = ML / "artifacts" / "advanced_features"
MODELS_DIR = ML / "artifacts" / "models"
MODEL_ORDER = ("decision_tree", "logistic_regression", "random_forest", "knn", "svm")
DISPLAY_NAMES = {
    "decision_tree": "Decision Tree",
    "logistic_regression": "Logistic Regression",
    "random_forest": "Random Forest",
    "knn": "K-Nearest Neighbors",
    "svm": "Support Vector Machine",
}
THRESHOLDS_TESTED = (0.15, 0.30, 0.50, 0.70, 0.85)


def build_training_reference_profile(X_train: pd.DataFrame) -> dict:
    """Compute marginal reference stats strictly from the 653-row training partition."""
    features_stats = {}
    for feat in FEATURES:
        col = X_train[feat].astype(float)
        q1 = float(col.quantile(0.25))
        med = float(col.quantile(0.50))
        q3 = float(col.quantile(0.75))
        iqr = q3 - q1
        zero_iqr = iqr == 0.0
        features_stats[feat] = {
            "count": int(col.count()),
            "missing_count": int(col.isna().sum()),
            "min": float(col.min()),
            "max": float(col.max()),
            "q1": q1,
            "median": med,
            "q3": q3,
            "iqr": iqr,
            "p5": float(col.quantile(0.05)),
            "p95": float(col.quantile(0.95)),
            "is_constant": bool(col.nunique(dropna=True) <= 1),
            "zero_iqr": zero_iqr,
            "fence_low": q1 - IQR_MULTIPLIER * iqr if not zero_iqr else float(col.min()),
            "fence_high": q3 + IQR_MULTIPLIER * iqr if not zero_iqr else float(col.max()),
            "extreme_low": q1 - EXTREME_IQR_MULTIPLIER * iqr if not zero_iqr else float(col.min()),
            "extreme_high": q3 + EXTREME_IQR_MULTIPLIER * iqr if not zero_iqr else float(col.max()),
        }

    return {
        "version": "1.0.0",
        "scope": "training_partition_only",
        "training_rows": len(X_train),
        "seed": SEED,
        "dataset_sha256": RELEASE["dataset_sha256"],
        "ordered_features": list(FEATURES),
        "methodology": (
            "Marginal per-feature summary statistics computed strictly on the 653-row "
            "stratified training partition (seed 42). Predetermined rules: outside observed "
            "training [min, max], Tukey 1.5xIQR fence, and 3.0xIQR extreme deviation fence. "
            "No holdout rows were used to compute statistics or select thresholds."
        ),
        "features": features_stats,
    }


def evaluate_explainability(
    dt_pipeline,
    X_test: pd.DataFrame,
    y_test: list[int],
    holdout_ids: list[int],
) -> tuple[dict, dict]:
    """Audit exact Decision Tree explanation fidelity across all 163 reused holdout rows."""
    est = dt_pipeline.named_steps["model"]
    classes = [int(c) for c in est.classes_]
    pos_idx = classes.index(1)

    actual_leaves = est.apply(X_test)
    actual_probs = dt_pipeline.predict_proba(X_test)[:, pos_idx]

    total = len(X_test)
    leaf_matches = 0
    path_matches = 0
    max_prob_err = 0.0
    prob_errs: list[float] = []
    path_lengths: list[int] = []
    cls_checks = 0
    cls_matches = 0
    pos_preds_at_half = 0
    neg_preds_at_half = 0

    tp_example = None
    tn_example = None
    err_example = None

    for idx in range(total):
        values = [float(X_test.iloc[idx][f]) for f in FEATURES]
        actual_leaf = int(actual_leaves[idx])
        actual_p = float(actual_probs[idx])
        truth = int(y_test[idx])
        csv_line = int(holdout_ids[idx])

        exp = explain_decision_tree(
            dt_pipeline,
            values,
            list(FEATURES),
            threshold=0.50,
            model_id="decision_tree",
        )
        assert exp["available"] is True

        # Verify leaf match
        if exp["leaf"]["node_id"] == actual_leaf:
            leaf_matches += 1

        # Verify every branch condition matches internal tree decision
        tree = est.tree_
        all_steps_valid = True
        curr = 0
        for s in exp["steps"]:
            if s["node_id"] != curr:
                all_steps_valid = False
                break
            expected_left = s["model_input_value"] <= float(tree.threshold[curr])
            expected_branch = "left" if expected_left else "right"
            if s["branch"] != expected_branch:
                all_steps_valid = False
                break
            curr = int(tree.children_left[curr] if expected_left else tree.children_right[curr])
        if all_steps_valid and curr == actual_leaf:
            path_matches += 1

        err = abs(exp["positive_probability"] - actual_p)
        prob_errs.append(err)
        max_prob_err = max(max_prob_err, err)
        path_lengths.append(exp["path_length"])

        pred_half = 1 if actual_p >= 0.50 else 0
        if pred_half == 1:
            pos_preds_at_half += 1
        else:
            neg_preds_at_half += 1

        # Verify classification consistency across multiple thresholds
        for thr in THRESHOLDS_TESTED:
            exp_t = explain_decision_tree(
                dt_pipeline, values, list(FEATURES), threshold=thr, model_id="decision_tree"
            )
            cls_checks += 1
            if exp_t["prediction"] == (1 if actual_p >= thr else 0):
                cls_matches += 1

        # Capture first genuine TP, TN, and misclassified example (deterministic order)
        record = {
            "csv_line_number": csv_line,
            "actual_label": truth,
            "actual_label_name": "Long Method" if truth == 1 else "Non-smelly",
            "features": {f: float(X_test.iloc[idx][f]) for f in FEATURES},
            "explanation": exp,
        }
        if truth == 1 and pred_half == 1 and tp_example is None:
            tp_example = {"case": "true_positive", "title": "Correctly classified Long Method", **record}
        elif truth == 0 and pred_half == 0 and tn_example is None:
            tn_example = {"case": "true_negative", "title": "Correctly classified Non-smelly method", **record}
        elif truth != pred_half and err_example is None:
            err_kind = "false_negative" if truth == 1 else "false_positive"
            err_example = {
                "case": err_kind,
                "title": f"Misclassified method ({err_kind.replace('_', ' ')})",
                **record,
            }

    eval_payload = {
        "evaluation_type": "implementation_fidelity_audit",
        "holdout_reused": True,
        "holdout_note": (
            "This evaluates exact explanation fidelity on the reused 163-row holdout partition "
            "(not an independent generalization or user-study evaluation)."
        ),
        "model_id": "decision_tree",
        "evaluated_records": total,
        "thresholds_tested": list(THRESHOLDS_TESTED),
        "total_threshold_checks": cls_checks,
        "path_fidelity_rate": path_matches / total,
        "leaf_match_rate": leaf_matches / total,
        "classification_match_rate": cls_matches / cls_checks,
        "max_probability_reconstruction_error": max_prob_err,
        "mean_probability_reconstruction_error": float(np.mean(prob_errs)),
        "probability_tolerance": 1e-5,
        "positive_predictions_at_0_50": pos_preds_at_half,
        "negative_predictions_at_0_50": neg_preds_at_half,
        "path_length_stats": {
            "mean": round(float(np.mean(path_lengths)), 4),
            "min": int(min(path_lengths)),
            "max": int(max(path_lengths)),
        },
        "global_feature_importance": explain_decision_tree(
            dt_pipeline,
            [float(X_test.iloc[0][f]) for f in FEATURES],
            list(FEATURES),
            threshold=0.50,
            model_id="decision_tree",
        )["global_feature_importance"],
    }
    examples_payload = {
        "holdout_reused": True,
        "model_id": "decision_tree",
        "threshold": 0.50,
        "examples": [ex for ex in (tp_example, tn_example, err_example) if ex is not None],
    }
    return eval_payload, examples_payload


def _subgroup_stats(name: str, mask: list[bool], errors: list[bool]) -> dict:
    n = sum(mask)
    errs = sum(e for m, e in zip(mask, errors, strict=True) if m)
    rate = (errs / n) if n > 0 else None
    note = "inconclusive (small subgroup, n < 20)" if 0 < n < 20 else ("empty subgroup" if n == 0 else None)
    return {
        "subgroup": name,
        "count": n,
        "pct_of_holdout": round(n / len(mask) * 100.0, 2),
        "dt_errors": errs,
        "dt_error_rate": round(rate, 4) if rate is not None else None,
        "note": note,
    }


def evaluate_reliability(
    pipelines: dict,
    reference_profile: dict,
    X_test: pd.DataFrame,
    y_test: list[int],
) -> tuple[dict, list[dict]]:
    """Descriptive reliability audit on the 163 reused holdout rows (no threshold tuning)."""
    threshold = 0.50
    total = len(X_test)

    oor_flags: list[bool] = []
    iqr_flags: list[bool] = []
    ext_flags: list[bool] = []
    mixed_flags: list[bool] = []
    unanimous_flags: list[bool] = []
    near_thr_flags: list[bool] = []
    dt_errors: list[bool] = []

    for idx in range(total):
        row_df = X_test.iloc[[idx]]
        row_dict = {f: float(X_test.iloc[idx][f]) for f in FEATURES}
        truth = int(y_test[idx])

        dist = check_training_distribution(row_dict, reference_profile)
        oor_flags.append(len(dist["outside_training_range"]) > 0)
        iqr_flags.append(len(dist["outside_iqr_fence"]) > 0)
        ext_flags.append(len(dist["extreme_deviations"]) > 0)

        per_model = []
        dt_prob = None
        dt_pred = None
        for mid in MODEL_ORDER:
            pipe = pipelines[mid]
            classes = [int(c) for c in pipe.classes_]
            p_pos = float(pipe.predict_proba(row_df)[0][classes.index(1)])
            pred = 1 if p_pos >= threshold else 0
            per_model.append(
                {
                    "id": mid,
                    "display_name": DISPLAY_NAMES[mid],
                    "available": True,
                    "positive_probability": round(p_pos, 6),
                    "prediction": pred,
                    "threshold": threshold,
                }
            )
            if mid == "decision_tree":
                dt_prob = p_pos
                dt_pred = pred

        dis = compute_disagreement(per_model, threshold=threshold)
        mixed_flags.append(dis["mixed"])
        unanimous_flags.append(dis["unanimous"])

        sens = compute_threshold_sensitivity(dt_prob, threshold, margin=DEFAULT_SENSITIVITY_MARGIN)
        near_thr_flags.append(sens["near_threshold"])
        dt_errors.append(dt_pred != truth)

    subgroups = [
        _subgroup_stats("outside_training_range", oor_flags, dt_errors),
        _subgroup_stats("within_training_range", [not x for x in oor_flags], dt_errors),
        _subgroup_stats("outside_1_5x_iqr", iqr_flags, dt_errors),
        _subgroup_stats("within_1_5x_iqr", [not x for x in iqr_flags], dt_errors),
        _subgroup_stats("extreme_3x_iqr", ext_flags, dt_errors),
        _subgroup_stats("not_extreme_3x_iqr", [not x for x in ext_flags], dt_errors),
        _subgroup_stats("models_mixed", mixed_flags, dt_errors),
        _subgroup_stats("models_unanimous", unanimous_flags, dt_errors),
        _subgroup_stats("near_threshold_0_05", near_thr_flags, dt_errors),
        _subgroup_stats("away_from_threshold_0_05", [not x for x in near_thr_flags], dt_errors),
    ]

    payload = {
        "evaluation_type": "descriptive_reused_holdout_audit",
        "holdout_reused": True,
        "holdout_note": (
            "Descriptive evaluation on the reused 163-row holdout split strictly without "
            "tuning diagnostic thresholds. Treat small subgroups as inconclusive."
        ),
        "threshold": threshold,
        "sensitivity_margin": DEFAULT_SENSITIVITY_MARGIN,
        "iqr_multiplier": IQR_MULTIPLIER,
        "extreme_iqr_multiplier": EXTREME_IQR_MULTIPLIER,
        "total_holdout_rows": total,
        "default_dt_total_errors": sum(dt_errors),
        "default_dt_overall_error_rate": round(sum(dt_errors) / total, 4),
        "subgroups": subgroups,
    }
    return payload, subgroups


def _plot_decision_path(example: dict, out_path: Path) -> None:
    exp = example["explanation"]
    steps = exp["steps"]
    leaf = exp["leaf"]
    n_boxes = len(steps) + 1
    fig, ax = plt.subplots(figsize=(8.6, max(3.6, 1.05 * n_boxes)), layout="constrained")
    ax.set_xlim(0, 10)
    ax.set_ylim(-0.6, n_boxes - 0.1)
    ax.axis("off")

    for i, step in enumerate(steps):
        y = n_boxes - 1 - i
        text = (
            f"Step {step['step']} (node {step['node_id']}): {step['feature']} = {step['observed_value']:g} "
            f"{step['operator']} {step['split_threshold']:.4f}  →  {step['branch']} "
            f"(n={step['n_node_samples']}, P(1)={step['node_positive_probability']:.2f})"
        )
        ax.text(
            0.35, y, text, va="center", ha="left", fontsize=9.2,
            bbox={"boxstyle": "round,pad=0.45", "facecolor": "#F1F5F9", "edgecolor": "#475569", "linewidth": 1.0},
        )
        ax.annotate(
            "", xy=(0.9, y - 0.62), xytext=(0.9, y - 0.25),
            arrowprops={"arrowstyle": "->", "color": "#475569", "lw": 1.2},
        )

    leaf_text = (
        f"Leaf {leaf['node_id']} (n={leaf['n_node_samples']}): "
        f"P(Long Method) = {leaf['positive_probability']:.4f} vs threshold {exp['threshold']:.2f}  "
        f"→  Pred: {exp['prediction']} ({exp['label']})  |  Actual: {example['actual_label']}"
    )
    is_correct = exp["prediction"] == example["actual_label"]
    face = "#ECFDF5" if is_correct else "#FEF2F2"
    edge = "#059669" if is_correct else "#DC2626"
    ax.text(
        0.35, 0, leaf_text, va="center", ha="left", fontsize=9.3, fontweight="bold",
        bbox={"boxstyle": "round,pad=0.48", "facecolor": face, "edgecolor": edge, "linewidth": 1.3},
    )
    ax.set_title(
        f"Exact Decision Tree Path — CSV Line {example['csv_line_number']} ({example['title']})",
        fontsize=11, loc="left", pad=8,
    )
    fig.savefig(out_path, dpi=140)
    plt.close(fig)


def _plot_agreement_vs_error(subgroups: list[dict], out_path: Path) -> None:
    by_name = {s["subgroup"]: s for s in subgroups}
    picked = [by_name["models_unanimous"], by_name["models_mixed"]]
    labels = [
        f"All 5 agree\n(n={picked[0]['count']})",
        f"Models disagree\n(n={picked[1]['count']})",
    ]
    rates = [(s["dt_error_rate"] or 0.0) * 100.0 for s in picked]
    fig, ax = plt.subplots(figsize=(6.4, 4.0), layout="constrained")
    bars = ax.bar(labels, rates, color=["#2E6F9E", "#C45B3B"], width=0.5)
    ax.set_ylabel("Default Decision Tree error rate (%)")
    ax.set_title("Model Agreement vs. Observed Error Rate (Reused Holdout, n = 163)")
    ax.set_ylim(0, max(rates + [5.0]) * 1.28)
    ax.grid(axis="y", color="#E5E7EB", linewidth=0.7)
    ax.set_axisbelow(True)
    for bar, s, rate in zip(bars, picked, rates, strict=True):
        ax.text(
            bar.get_x() + bar.get_width() / 2, rate + 0.6,
            f"{rate:.1f}% ({s['dt_errors']}/{s['count']})",
            ha="center", va="bottom", fontsize=9.2, fontweight="bold",
        )
    fig.savefig(out_path, dpi=140)
    plt.close(fig)


def _plot_diagnostics_comparison(subgroups: list[dict], out_path: Path) -> None:
    by_name = {s["subgroup"]: s for s in subgroups}
    pairs = [
        ("Training range", "within_training_range", "outside_training_range"),
        ("1.5×IQR fence", "within_1_5x_iqr", "outside_1_5x_iqr"),
        ("3×IQR extreme", "not_extreme_3x_iqr", "extreme_3x_iqr"),
        ("Near thr (±0.05)", "away_from_threshold_0_05", "near_threshold_0_05"),
    ]
    x = np.arange(len(pairs))
    width = 0.36
    unflagged_rates = [(by_name[u]["dt_error_rate"] or 0.0) * 100.0 for _, u, _ in pairs]
    flagged_rates = [(by_name[f]["dt_error_rate"] or 0.0) * 100.0 for _, _, f in pairs]

    fig, ax = plt.subplots(figsize=(9.0, 4.4), layout="constrained")
    b1 = ax.bar(x - width / 2, unflagged_rates, width, label="Unflagged", color="#2E6F9E")
    b2 = ax.bar(x + width / 2, flagged_rates, width, label="Flagged", color="#C45B3B")
    ax.set_xticks(x, labels=[p[0] for p in pairs])
    ax.set_ylabel("Default Decision Tree error rate (%)")
    ax.set_title("Flagged vs. Unflagged Diagnostic Subgroups (Reused Holdout, n = 163)")
    ax.set_ylim(0, max(unflagged_rates + flagged_rates + [5.0]) * 1.3)
    ax.grid(axis="y", color="#E5E7EB", linewidth=0.7)
    ax.set_axisbelow(True)
    ax.legend(frameon=False)

    for bar, (_, u, _) in zip(b1, pairs, strict=True):
        s = by_name[u]
        ax.text(
            bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.5,
            f"{s['dt_errors']}/{s['count']}", ha="center", va="bottom", fontsize=8.0,
        )
    for bar, (_, _, f) in zip(b2, pairs, strict=True):
        s = by_name[f]
        ax.text(
            bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.5,
            f"{s['dt_errors']}/{s['count']}", ha="center", va="bottom", fontsize=8.0,
        )
    fig.savefig(out_path, dpi=140)
    plt.close(fig)


def run() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows, _removed = load_data()
    folds, holdout = partitions(rows)
    train_ids = sorted(i for fold in folds for i in fold)

    X_train = pd.DataFrame([rows[i][0] for i in train_ids], index=train_ids, columns=FEATURES)
    X_test = pd.DataFrame([rows[i][0] for i in holdout], index=holdout, columns=FEATURES)
    y_test = [rows[i][1] for i in holdout]

    pipelines = {name: joblib.load(MODELS_DIR / f"{name}.joblib") for name in MODEL_ORDER}

    profile = build_training_reference_profile(X_train)
    (OUT / "training_reference_profile.json").write_text(
        json.dumps(profile, indent=2) + "\n", encoding="utf-8"
    )

    exp_eval, exp_examples = evaluate_explainability(
        pipelines["decision_tree"], X_test, y_test, holdout
    )
    (OUT / "explainability_evaluation.json").write_text(
        json.dumps(exp_eval, indent=2) + "\n", encoding="utf-8"
    )
    (OUT / "explanation_examples.json").write_text(
        json.dumps(exp_examples, indent=2) + "\n", encoding="utf-8"
    )

    rel_eval, subgroups = evaluate_reliability(pipelines, profile, X_test, y_test)
    (OUT / "reliability_evaluation.json").write_text(
        json.dumps(rel_eval, indent=2) + "\n", encoding="utf-8"
    )
    with (OUT / "reliability_comparison.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=["subgroup", "count", "pct_of_holdout", "dt_errors", "dt_error_rate", "note"],
        )
        writer.writeheader()
        writer.writerows(subgroups)

    # Pick the misclassified example (if present) or first TP example for the decision-path plot
    plot_target = next(
        (ex for ex in exp_examples["examples"] if ex["case"].startswith("false_")),
        exp_examples["examples"][0],
    )
    _plot_decision_path(plot_target, OUT / "decision_path_example.png")
    _plot_agreement_vs_error(subgroups, OUT / "model_agreement_vs_error.png")
    _plot_diagnostics_comparison(subgroups, OUT / "diagnostic_flagged_vs_unflagged.png")

    print("=== EXPLAINABILITY FIDELITY ===")
    print(json.dumps({k: v for k, v in exp_eval.items() if k != "global_feature_importance"}, indent=2))
    print("\n=== RELIABILITY SUBGROUPS (REUSED HOLDOUT, n=163) ===")
    print(json.dumps(rel_eval, indent=2))


if __name__ == "__main__":
    run()

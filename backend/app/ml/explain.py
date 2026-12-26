"""Exact local Decision Tree decision-path extraction and global feature importance."""
from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from sklearn.tree import DecisionTreeClassifier

FEATURE_DISPLAY_NAMES: dict[str, str] = {
    "loc": "Physical LOC (loc)",
    "lloc": "Logical LOC (lloc)",
    "scloc": "Source Code LOC (scloc)",
    "comments": "Comment lines (comments)",
    "single_comments": "Single-line comments (single_comments)",
    "multi_comments": "Multiline comments/docstrings (multi_comments)",
    "blanks": "Blank lines (blanks)",
    "h1": "Distinct operators (h1)",
    "h2": "Distinct operands (h2)",
    "n1": "Total operators (n1)",
    "n2": "Total operands (n2)",
    "vocabulary": "Halstead vocabulary",
    "length": "Halstead length",
    "calculated_length": "Halstead calculated length",
    "volume": "Halstead volume",
    "difficulty": "Halstead difficulty",
    "effort": "Halstead effort",
    "time": "Halstead time estimate",
    "bugs": "Halstead bug estimate",
}

_SIZE_FEATURES = {"loc", "lloc", "scloc"}
_COMPLEXITY_FEATURES = {"difficulty", "effort", "time", "volume", "bugs", "h1", "h2", "n1", "n2", "length", "vocabulary", "calculated_length"}
_DOC_FEATURES = {"comments", "single_comments", "multi_comments", "blanks"}


def _extract_tree_estimator(pipeline: Any) -> DecisionTreeClassifier | None:
    if isinstance(pipeline, DecisionTreeClassifier):
        return pipeline
    if hasattr(pipeline, "named_steps"):
        final_step = pipeline.named_steps.get("model")
        if isinstance(final_step, DecisionTreeClassifier):
            return final_step
    if hasattr(pipeline, "steps") and pipeline.steps:
        last_est = pipeline.steps[-1][1]
        if isinstance(last_est, DecisionTreeClassifier):
            return last_est
    return None


def _node_probabilities(raw_values: np.ndarray, classes: list[int]) -> dict[str, float]:
    row = np.asarray(raw_values, dtype=float).ravel()
    total = float(row.sum())
    if total <= 0.0 or not math.isfinite(total):
        raise ValueError("Decision Tree node value distribution is invalid.")
    # Works for both sklearn >= 1.4 normalized proportions (sum≈1) and legacy counts.
    probs = row / total
    return {str(cls): round(float(p), 6) for cls, p in zip(classes, probs, strict=True)}


def _build_recommendations(steps: list[dict[str, Any]], prediction: int) -> list[dict[str, str]]:
    if not steps:
        return []
    recs: list[dict[str, str]] = []
    seen_groups: set[str] = set()
    for step in steps:
        feat = step["feature"]
        val = step["observed_value"]
        thr = step["split_threshold"]
        if feat in _SIZE_FEATURES and step["branch"] == "right" and "size" not in seen_groups:
            seen_groups.add("size")
            recs.append(
                {
                    "category": "size",
                    "feature": feat,
                    "suggestion": (
                        f"Observed {feat}={val:g} exceeded the learned split {thr:.4f}. "
                        "Consider extracting cohesive sub-tasks into helper functions if this method has multiple responsibilities."
                    ),
                }
            )
        elif feat in _COMPLEXITY_FEATURES and step["branch"] == "right" and "complexity" not in seen_groups:
            seen_groups.add("complexity")
            recs.append(
                {
                    "category": "complexity",
                    "feature": feat,
                    "suggestion": (
                        f"Observed {feat}={val:g} exceeded the learned split {thr:.4f}. "
                        "Consider simplifying expressions, flattening nested control flow, or reducing distinct operands/operators."
                    ),
                }
            )
        elif feat in _DOC_FEATURES and step["branch"] == "right" and "docs" not in seen_groups:
            seen_groups.add("docs")
            recs.append(
                {
                    "category": "comments_or_layout",
                    "feature": feat,
                    "suggestion": (
                        f"Observed {feat}={val:g} exceeded the learned split {thr:.4f}. "
                        "Inspect whether lengthy docstrings, inline comments, or blank lines affect perceived method span."
                    ),
                }
            )
    if prediction == 1 and not recs:
        recs.append(
            {
                "category": "general",
                "feature": steps[-1]["feature"],
                "suggestion": (
                    "Review whether the method combines distinct stages that can be decomposed into smaller functions."
                ),
            }
        )
    return recs


def explain_decision_tree(
    pipeline: Any,
    ordered_values: list[float],
    ordered_features: list[str],
    threshold: float,
    model_id: str,
) -> dict[str, Any]:
    """Return an exact decision-path explanation from a fitted DecisionTreeClassifier."""
    if model_id != "decision_tree":
        return {
            "available": False,
            "model_id": model_id,
            "reason": (
                f"Exact decision-path explanations are only supported for 'decision_tree', "
                f"not '{model_id}'. You can inspect a separate Decision Tree reference explanation."
            ),
            "reference_explanation_supported": True,
            "steps": [],
            "leaf": None,
            "global_feature_importance": [],
            "recommendations": [],
            "limitations": [
                "Decision Tree paths describe only the Decision Tree model and are never reused as explanations for other algorithms."
            ],
        }

    estimator = _extract_tree_estimator(pipeline)
    if estimator is None or not hasattr(estimator, "tree_"):
        return {
            "available": False,
            "model_id": model_id,
            "reason": "Loaded artifact does not contain a fitted DecisionTreeClassifier.",
            "reference_explanation_supported": False,
            "steps": [],
            "leaf": None,
            "global_feature_importance": [],
            "recommendations": [],
            "limitations": [],
        }

    classes = [int(c) for c in estimator.classes_]
    if 1 not in classes:
        return {
            "available": False,
            "model_id": model_id,
            "reason": f"Decision Tree classes {classes} do not contain positive label 1.",
            "reference_explanation_supported": False,
            "steps": [],
            "leaf": None,
            "global_feature_importance": [],
            "recommendations": [],
            "limitations": [],
        }
    pos_idx = classes.index(1)

    # Note: verify whether pipeline applies preprocessing before the tree.
    preprocessing_applied = False
    frame = pd.DataFrame([ordered_values], columns=ordered_features)
    model_input_row = np.asarray([ordered_values], dtype=float)
    estimator_input: Any = frame
    if hasattr(pipeline, "steps") and len(pipeline.steps) > 1:
        preprocessing_applied = True
        transformed = pipeline[:-1].transform(frame)
        model_input_row = np.asarray(transformed, dtype=float)
        estimator_input = model_input_row

    tree = estimator.tree_
    node_indicator = estimator.decision_path(estimator_input)
    node_indices = node_indicator.indices[node_indicator.indptr[0] : node_indicator.indptr[1]]
    leaf_id = int(estimator.apply(estimator_input)[0])

    # Internal decision nodes only (exclude final leaf node)
    steps: list[dict[str, Any]] = []
    for step_num, raw_node_id in enumerate(node_indices, start=1):
        node_id = int(raw_node_id)
        if node_id == leaf_id:
            continue
        feat_idx = int(tree.feature[node_id])
        feat_name = ordered_features[feat_idx]
        observed_orig = float(ordered_values[feat_idx])
        observed_model = float(model_input_row[0, feat_idx])
        split_thr = float(tree.threshold[node_id])
        goes_left = observed_model <= split_thr
        next_node = int(tree.children_left[node_id] if goes_left else tree.children_right[node_id])
        operator = "<=" if goes_left else ">"
        branch = "left" if goes_left else "right"
        node_probs = _node_probabilities(tree.value[node_id], classes)
        pos_prob_node = node_probs[str(1)]

        steps.append(
            {
                "step": step_num,
                "node_id": node_id,
                "next_node_id": next_node,
                "feature": feat_name,
                "feature_label": FEATURE_DISPLAY_NAMES.get(feat_name, feat_name),
                "observed_value": observed_orig,
                "model_input_value": observed_model,
                "split_threshold": round(split_thr, 6),
                "split_threshold_raw": split_thr,
                "operator": operator,
                "branch": branch,
                "n_node_samples": int(tree.n_node_samples[node_id]),
                "node_positive_probability": pos_prob_node,
                "explanation": (
                    f"{FEATURE_DISPLAY_NAMES.get(feat_name, feat_name)} = {observed_orig:g} "
                    f"{operator} {split_thr:.4f} (learned split), follow {branch} branch to node {next_node}."
                ),
            }
        )

    leaf_probs_raw = np.asarray(tree.value[leaf_id], dtype=float).ravel()
    leaf_probs_norm = leaf_probs_raw / float(leaf_probs_raw.sum())
    leaf_pos_raw = float(leaf_probs_norm[pos_idx])
    leaf_probs = {str(cls): round(float(p), 6) for cls, p in zip(classes, leaf_probs_norm, strict=True)}
    prediction = 1 if leaf_pos_raw >= threshold else 0
    label = "Long Method" if prediction == 1 else "Non-smelly"

    # Global Gini feature importance across the fitted tree (NOT local prediction attribution).
    importances = [
        {
            "feature": name,
            "feature_label": FEATURE_DISPLAY_NAMES.get(name, name),
            "importance": round(float(val), 6),
            "in_current_path": any(s["feature"] == name for s in steps),
        }
        for name, val in zip(ordered_features, estimator.feature_importances_, strict=True)
    ]
    importances.sort(key=lambda item: (-item["importance"], item["feature"]))

    summary = (
        f"Followed {len(steps)} decision {'step' if len(steps) == 1 else 'steps'} to leaf {leaf_id} "
        f"({int(tree.n_node_samples[leaf_id])} training samples), yielding P(Long Method) = "
        f"{leaf_pos_raw:.4f}. Compared against classification threshold {threshold:.2f}, "
        f"the prediction is {prediction} ({label})."
    )

    return {
        "available": True,
        "model_id": model_id,
        "method": "exact_sklearn_decision_path",
        "preprocessing_applied": preprocessing_applied,
        "path_length": len(steps),
        "steps": steps,
        "leaf": {
            "node_id": leaf_id,
            "n_node_samples": int(tree.n_node_samples[leaf_id]),
            "class_probabilities": leaf_probs,
            "positive_probability": round(leaf_pos_raw, 6),
        },
        "positive_probability": round(leaf_pos_raw, 6),
        "threshold": threshold,
        "prediction": prediction,
        "label": label,
        "summary": summary,
        "global_feature_importance": importances,
        "recommendations": _build_recommendations(steps, prediction),
        "limitations": [
            "The decision path reflects how this fitted Decision Tree partitioned the published training metrics — it is not a causal explanation or SHAP attribution.",
            "Tree split thresholds (learned during training) are distinct from the user-adjustable classification threshold applied at the final leaf.",
            "Global Gini feature importance summarizes the entire fitted tree and does not quantify individual feature contributions for this single row.",
            "Applying refactoring suggestions does not guarantee improved code quality or a changed ML prediction.",
        ],
    }

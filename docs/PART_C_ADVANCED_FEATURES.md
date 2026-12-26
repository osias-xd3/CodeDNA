# Part C — Advanced ML Features: Explainable AI & Prediction Reliability

**Branch:** `ml-compliance`  
**Phase:** 11 (Part C of AIC354 Machine Learning Fundamentals Lab Final Project)  
**Scope:** Offline tabular Long Method inference (`live_validated: false`, `live_predictions_available: false`)

---

## 1. Objectives

1. **Explainable AI (Exact Decision Tree Explanations):** Provide exact, auditable, model-derived local explanations showing *why* the fitted Decision Tree classified a given 19-feature vector, paired with global Gini feature importance and rule-grounded refactoring hints.
2. **Prediction Reliability Analysis:** Surface three separate diagnostic signals indicating when an ML prediction warrants closer scrutiny—without inventing a composite confidence percentage:
   - Training-distribution compatibility (marginal, training-only reference profile).
   - Multi-model disagreement across all five saved pipelines.
   - Classification threshold sensitivity around the user's chosen cutoff.

## 2. Relevance to CodeDNA

Long Method predictions affect developer refactoring decisions. Black-box labels give no clue whether a flag stemmed from executable code length (`scloc`), Halstead complexity (`time`/`difficulty`), or unusual input scale (e.g., methods far larger than any training example). Pairing exact tree-path tracing with independent reliability signals lets developers audit both *how* the model reached a decision and *when* the models or training distribution warn of uncertainty.

## 3. Implementation Architecture

- **Backend Explainability:** [`backend/app/ml/explain.py`](../backend/app/ml/explain.py) — pure scikit-learn `tree_` / `decision_path()` / `apply()` extractor.
- **Backend Reliability:** [`backend/app/ml/reliability.py`](../backend/app/ml/reliability.py) — training-distribution check, multi-model disagreement aggregator, threshold sensitivity calculator, and summary message generator.
- **Inference & API Wiring:** [`backend/app/ml/evaluation.py`](../backend/app/ml/evaluation.py) & [`backend/app/api/routes.py`](../backend/app/api/routes.py):
  - `POST /api/evaluation/predict` (extended backward-compatibly with `explanation` and `reliability`).
  - `POST /api/evaluation/explain` (returns Decision Tree path explanation, or `available: false` with honest notice for non-tree models).
  - `POST /api/evaluation/reliability` (standalone diagnostics bundle).
  - `GET /api/evaluation/reference-profile` (returns the 653-row training-only reference profile).
- **Reproducible Evaluation Script:** [`ml/advanced_eval.py`](../ml/advanced_eval.py)
- **Frontend Components:** [`ExplainabilityPanel.jsx`](../frontend/src/components/ExplainabilityPanel.jsx) & [`ReliabilityPanel.jsx`](../frontend/src/components/ReliabilityPanel.jsx) embedded inside [`PredictionLab.jsx`](../frontend/src/components/PredictionLab.jsx) using the existing monochromatic design system.

## 4. Exact Decision Tree Explanation Methodology

- Accepts only a fitted `DecisionTreeClassifier` (extracted from `pipeline.named_steps["model"]`). For `logistic_regression`, `random_forest`, `knn`, and `svm`, returns `available: false` and never pretends Decision Tree splits explain those models.
- Uses native scikit-learn `decision_path()`, `apply()`, `tree_.feature`, `tree_.threshold`, `tree_.children_left`, `tree_.children_right`, `tree_.value`, and `tree_.n_node_samples`.
- Handles both sklearn ≥ 1.4 normalized `tree_.value` proportions and legacy raw counts.
- Distinguishes **learned tree split thresholds** from the **user-adjustable classification threshold** applied at the final leaf.
- Exposes **global Gini feature importance** across all 19 features (`scloc=0.8781`, `time=0.0485`, `h2=0.0226`, `blanks=0.0177`, `difficulty=0.0148`, `comments=0.0142`, `loc=0.0031`, `lloc=0.0009`; remaining 11 = `0.0`), clearly labeled as global tree importance—not local SHAP values or causal attributions.

## 5. Training-Distribution Reference Methodology

- Computed strictly on the **653-row stratified training partition** (`seed = 42`, SHA-256 `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`) and saved to [`ml/artifacts/advanced_features/training_reference_profile.json`](../ml/artifacts/advanced_features/training_reference_profile.json).
- Zero holdout rows were used to compute statistics or choose fences.
- Predetermined fixed rules (never tuned on holdout):
  - **Outside observed training range:** `value < min` or `value > max`.
  - **Tukey 1.5×IQR fence:** `value < Q1 - 1.5×IQR` or `value > Q3 + 1.5×IQR` (suppressed safely when `IQR = 0` or feature is constant).
  - **Extreme 3.0×IQR deviation:** `value < Q1 - 3.0×IQR` or `value > Q3 + 3.0×IQR`.

## 6. Multi-Model Disagreement Methodology

- Evaluates all 5 allowlisted cached pipelines (`decision_tree`, `logistic_regression`, `random_forest`, `knn`, `svm`) on the same validated 19-feature vector using the **exact same user threshold**.
- Tracks `evaluated_count`, `unavailable_count`, `positive_count`, `negative_count`, `agreement_status` (`unanimous_positive`, `unanimous_negative`, `mixed`, `single_model`, `unavailable`), and `probability_range` (`min`, `max`, `spread`).
- Unavailable/corrupted models are excluded from voting counts rather than treated as negative predictions. Majority vote never overrides the user's selected model.

## 7. Threshold Sensitivity Methodology

- Computes `distance = |P(Long Method) - threshold|` against a predetermined heuristic margin of **`±0.05`**.
- Flags `near_threshold` (`distance <= 0.05`) and `would_flip_within_margin` (whether shifting the threshold within `[max(0, t-0.05), min(1, t+0.05)]` flips the binary classification).
- Explicitly labeled as a heuristic, not a calibrated uncertainty estimate.

## 8. Actual Evaluation Results (`ml/artifacts/advanced_features/`)

### 8.1 Explainability Fidelity Audit (`n = 163` reused holdout rows, 5 thresholds = 815 checks)

| Metric | Observed Result |
|---|---:|
| Path fidelity rate | **1.0000** (`163 / 163`) |
| Leaf match rate | **1.0000** (`163 / 163`) |
| Classification match rate across `[0.15, 0.30, 0.50, 0.70, 0.85]` | **1.0000** (`815 / 815`) |
| Max probability reconstruction error | **`3.33e-7`** (tolerance `1e-5`) |
| Mean probability reconstruction error | **`5.55e-9`** |
| Path length (min / mean / max) | **`2` / `4.0982` / `6`** |
| Predictions at `threshold=0.50` | `41` Long Method / `122` Non-smelly |

### 8.2 Reliability Descriptive Audit (`n = 163` reused holdout rows, default DT errors = `9 / 163` = `5.52%`)

| Subgroup | Count | % of Holdout | DT Errors | DT Error Rate | Interpretation Note |
|---|---:|---:|---:|---:|---|
| `outside_training_range` | 2 | 1.23% | 2 | 100.0% | **Inconclusive** (small subgroup, `n < 20`) |
| `within_training_range` | 161 | 98.77% | 7 | 4.35% | Baseline in-range group |
| `outside_1_5x_iqr` | 44 | 26.99% | 5 | 11.36% | Higher observed error rate (descriptive) |
| `within_1_5x_iqr` | 119 | 73.01% | 4 | 3.36% | Lower observed error rate |
| `extreme_3x_iqr` | 26 | 15.95% | 2 | 7.69% | Modestly higher error rate (small error count) |
| `not_extreme_3x_iqr` | 137 | 84.05% | 7 | 5.11% | Comparison group |
| `models_mixed` | 16 | 9.82% | 6 | 37.50% | **Inconclusive** (small subgroup, `n < 20`) |
| `models_unanimous` | 147 | 90.18% | 3 | 2.04% | Low error rate when all 5 agree |
| `near_threshold_0_05` | 0 | 0.00% | 0 | `—` | **Empty subgroup** at `t=0.50` (tree leaves sit away from `0.50`) |
| `away_from_threshold_0_05` | 163 | 100.00% | 9 | 5.52% | All holdout rows at `t=0.50` |

**Honest conclusion:** While flagged groups (`outside_1_5x_iqr`: 11.36% vs 3.36%; `models_mixed`: 37.5% vs 2.04%; `outside_training_range`: 2/2 errors) show *directionally higher* observed error rates on the reused holdout, sample sizes for `outside_training_range` (`n=2`) and `models_mixed` (`n=16`) are too small—and `near_threshold_0_05` is empty at `t=0.50`—to make general statistical claims. These signals are presented strictly as **inspection aids**, not calibrated error predictors.

## 9. Representative Prediction Examples

1. **True Positive — CSV line 134** (actual `1`, pred `1`, `P(1) = 1.0000`, 4 steps): `scloc=57 > 40.5` → `time=304.18 > 53.22` → `loc=70 <= 72.5` → `comments=1 <= 4.5` → Leaf 30 (`13` rows).
2. **True Negative — CSV line 773** (actual `0`, pred `0`, `P(1) = 0.0000`, 4 steps): `scloc=16 <= 40.5` → `blanks=11 <= 19.5` → `scloc=16 <= 37.5` → `comments=0 <= 1.5` → Leaf 4 (`315` rows).
3. **False Positive — CSV line 425** (actual `0`, pred `1`, `P(1) = 1.0000`, 3 steps): `scloc=737 > 40.5` → `time=2055.07 > 53.22` → `loc=1363 > 72.5` → Leaf 32 (`104` rows). *Note: `loc=1363` is nearly 3× the training max (`459`), so the distribution diagnostic immediately flags this row!*
4. **False Negative (Prediction Lab demo) — CSV line 19** (actual `1`, pred `0`, `P(1) = 0.1429`, 6 steps): `scloc=110 > 40.5` → `time=16.33 <= 53.22` → `difficulty=1.65 > 0.94` → `h2=17 > 6.5` → `comments=9 > 7.5` → `blanks=9 <= 13.5` → Leaf 26 (`7` rows). *All 5 models split `3 Long vs. 2 Clean` (`14.3%–100.0%`, spread `85.7 pp`).*

## 10. Screenshots

*No automated browser screenshots were captured because Chromium/Playwright are unavailable in this environment.* Generated matplotlib evaluation charts are stored under `ml/artifacts/advanced_features/`:
- `decision_path_example.png`
- `model_agreement_vs_error.png`
- `diagnostic_flagged_vs_unflagged.png`

## 11. Reproduction Instructions

```bash
.venv-phase4/bin/python -m ml.advanced_eval
.venv-phase4/bin/python -m pytest backend/tests ml/tests -q
.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests
npm --prefix frontend run build
```

## 12. Limitations (Preserved Explicitly)

- Dataset size gap: **894 raw / 816 unique rows** (< 1,000 original usable records; see [DATASET_ALTERNATIVES.md](DATASET_ALTERNATIVES.md)).
- No project/file IDs — stratified row splits cannot measure cross-project generalization.
- Reused 163-row holdout partition (`holdout_reused: true`).
- Live source-code feature-extraction parity remains unverified (`live_validated: false`, `live_predictions_available: false`).
- Probabilities are uncalibrated estimates; neither agreement nor tree-path fidelity guarantees correctness.

## 13. Part C Requirement Mapping

| Part C Requirement | Implementation | Verification |
|---|---|---|
| Explainable AI (exact fitted model path) | `backend/app/ml/explain.py`, `POST /api/evaluation/explain`, `ExplainabilityPanel.jsx` | 100% path/leaf/classification fidelity across 163 rows × 5 thresholds (`815` checks) |
| Global vs. local feature distinction | Global Gini importances in expandable details; path steps clearly local | Verified in API schema & UI labels |
| Training-distribution compatibility | `training_reference_profile.json` (653 training rows only) + `check_training_distribution()` | Verified zero holdout leakage + constant/zero-IQR/extreme unit tests |
| Multi-model disagreement | `compute_disagreement()` across all 5 cached pipelines at same threshold | Verified mixed & partial-availability tests + UI table |
| Threshold sensitivity | `compute_threshold_sensitivity()` (`±0.05` heuristic margin) | Verified boundary `[0, 1]` & live slider recalculation |
| Reproducible usefulness evaluation | `ml/advanced_eval.py` + 3 JSONs, CSV, 3 PNGs | Committed under `ml/artifacts/advanced_features/` |

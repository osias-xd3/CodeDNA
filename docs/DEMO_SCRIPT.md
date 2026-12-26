# CodeDNA — 5-Minute Live Demonstration Script (Phase 12)

**Setup before presenting:** Start both servers and open **`http://127.0.0.1:5173`** in Firefox at `100%` zoom.
```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

---

## 0:00 – 0:30 | Project Introduction (`/` Homepage)
- **Action:** Show the homepage and top navigation (**Home**, **Analyzer**, **Compare**, **Model Lab** + green `API Connected` badge).
- **Script:** *“CodeDNA combines safe, non-executing Python static analysis with a reproducible offline Long Method ML study comparing five classifiers. Notice we clearly separate live static analysis from offline ML inference.”*
- **Backup:** If backend is offline, note the honest `API Offline` indicator and show `docs/FINAL_VERIFICATION_REPORT.md`.

## 0:30 – 1:15 | Dataset & EDA (Model Lab — Overview & Provenance)
- **Action:** Click **Model Lab**, scroll briefly past the KPI row to **Class distribution** and **Provenance & limitations**; optionally open `ml/notebooks/long_method.ipynb` (37 cells, 7 training-only EDA charts).
- **Script:** *“We use the published Sandouka & Aljamaan Zenodo dataset—894 raw rows, collapsed to 816 unique vectors after removing 78 duplicates before splitting, leaving 653 training and 163 holdout rows. We openly disclose that 894 is below the 1,000-row minimum, and we refused to inflate it with synthetic data or SMOTE.”*
- **Expected result:** `816` unique rows, `653 / 163` split, DOI link, SHA-256 copy button, reused-holdout disclosure visible.

## 1:15 – 2:00 | Model Training Results & Comparison (Model Lab — Comparison)
- **Action:** Start in **5-fold CV** view, hover chart bars, then toggle to **Held-out test**, and click **Decision Tree** and **Random Forest** rows to update the confusion matrix.
- **Script:** *“We evaluate five models—Logistic Regression, Decision Tree, Random Forest, KNN, and SVM—against Majority and LOC ≥ 50 baselines with scaling strictly inside CV folds. Decision Tree wins 5-fold CV mean F1 (`0.9070 ± 0.0277`, MCC `0.8755`), so it stays our default model even though Random Forest edged it out on the reused holdout (`0.9286` vs `0.8916`).”*
- **Expected result:** Decision Tree test confusion matrix shows `TN=117, FP=4, FN=5, TP=37`.

## 2:00 – 3:00 | Part B — Model Selection & Threshold Controls (Model Lab → Prediction Lab & Analyzer)
- **Action:** Scroll to **ML Prediction Lab**, select **Example 4 (CSV line 19, actual Long Method = 1)**, run **Decision Tree — Default** at `0.50`, drag slider down to **`0.14`**, click **Run prediction**, reset to `0.50`, then run **Support Vector Machine**. Quickly jump to **Analyzer** (`redundant.py` → `70`, compact ML model/threshold bar).
- **Script:** *“Because live source-row provenance isn't available, live ML stays disabled—Analyzer runs static analysis (`static-v1`) safely while sending your selected model and threshold config. Here in Prediction Lab, CSV line 19 gives Decision Tree probability `0.1429`: predicted clean at `0.50`, flipping to Long Method at `0.14` without changing the probability. Switching to SVM returns a real `100.0%` probability.”*
- **Expected result:** `decision_tree`: `p=0.142857` (`0` at `0.50`, `1` at `0.14`); `svm`: `p=0.999985` (`1` at `0.50`).

## 3:00 – 4:15 | Part C — Explainable AI & Reliability Diagnostics (Prediction Lab)
- **Action:** On **CSV line 19**, switch back to **Decision Tree — Default** at `0.50`, click **Run prediction**:
  1. Walk through **Explainable AI — Decision Path** (6 exact splits to Leaf 26, `7` training rows, `P=0.1429`).
  2. Expand **Global feature importance (entire tree) & limitations** (`scloc=0.8781 *`).
  3. Point to **Prediction Reliability Diagnostics**: 1 feature outside `1.5×IQR`, 5-model table showing **`Mixed: 3 Long vs. 2 Clean`** (spread `85.7 pp`), and the heuristic `±0.05` threshold sensitivity bar.
  4. *(Optional)* Switch back to **Support Vector Machine** and show that exact tree paths report `unavailable` until you explicitly click **Inspect Decision Tree reference**.
  5. *(Optional controlled fixture demo)* Temporarily edit `loc` from its current value to `1500` and click **Run prediction** to show the **Outside training range** warning table triggering live (clearly state it is a diagnostic perturbation fixture, then click **Reset**!).
- **Script:** *“Every explanation matches scikit-learn's internal tree 100% across all 163 rows × 5 thresholds (815 checks). For reliability, we show three separate signals—no fake composite confidence percentage—and we disclose that mixed-model and out-of-range subgroups are directionally riskier but statistically inconclusive due to small sample sizes.”*

## 4:15 – 5:00 | Limitations, Verification & Close
- **Action:** Show **Compare** (`Decompose complex.py`, `stock_price` CC `11 → 3`) or summarize directly.
- **Script:** *“All 93 automated tests pass, Ruff passes cleanly, and the Vite production build succeeds. Our main honest caveats are the 894-row published dataset count, missing project IDs, reused holdout, unverified live extraction parity, and pending manual browser sign-off. Thank you—happy to take questions.”*
- **Backup plan:** If live UI is unavailable, show `ml/artifacts/advanced_features/decision_path_example.png`, `model_agreement_vs_error.png`, `diagnostic_flagged_vs_unflagged.png`, and `docs/FINAL_VERIFICATION_REPORT.md`.

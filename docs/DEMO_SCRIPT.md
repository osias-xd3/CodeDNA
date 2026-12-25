# CodeDNA — 5-Minute Live Demo Script

**Setup before presenting:** Start both Uvicorn (`127.0.0.1:8000`) and Vite (`127.0.0.1:5173`), open **`http://127.0.0.1:5173`** in Firefox, and zoom cleanly to `100%`.

---

## 0:00 – 0:45 | Introduction & Architecture
- Greet the panel and state the goal: *“CodeDNA is a local Python code health analyzer, refactoring comparison workbench, and reproducible offline ML study for Long Method smell detection.”*
- Point to the header: **Analyzer**, **Compare**, **Model Lab**, and the live **`API Connected`** badge polling `GET /api/health`.
- Highlight safety design: *“Submitted Python is never executed or imported — it runs strictly as text through Python AST, Radon, and isolated Ruff.”*

## 0:45 – 2:15 | Screen 1 — Analyzer (`POST /api/analyze`)
1. Click **Analyze Code** on the default **`redundant.py`** preset.
   - Walk through the **Static Health Score (`70 / 100`, `static-v1`)** and penalty breakdown (`4` low = `−20`, `1` medium = `−10`).
   - Show the **Metrics** cards (`14` LOC, `2` functions, MI `73.04`, `5` findings).
   - Click the `DNA001` finding on line 14 — show the editor jumping straight to `print("after raise")`.
   - Switch to **Recommendations** tab and filter by severity (`Medium` → `All`).
2. Click **`complex.py`** → **Analyze Code**.
   - Score drops to **`80`**, `stock_price` shows **CC = 11** (`DNA002`, high severity `−20`).
3. Click **`invalid.py.txt`** → **Analyze Code**.
   - Status becomes **`invalid`**, score becomes **`—`** (no misleading score), and `PY-SYNTAX` points directly to line 1, column 24.
4. Point to the **ML Long Method Classification** notice:
   - *“We deliberately separate static heuristics from ML. Because the published research CSV has no row-to-source links or extraction script, live ML prediction is disabled (`live_validated: false`) — we never fake predictions or disguise a line-count rule as ML.”*
   - Click **Open Model Lab**.

## 2:15 – 3:30 | Screen 2 — Compare (`POST /api/compare`)
1. Click **Compare** in the top nav and run **`Clean up redundant.py`**.
   - Show the emerald signed deltas: **Health Score `+30`** (`70 → 100`), **Findings `−5`**, **LOC `−8`**, **MI `+8.82`**.
   - Show the **Resolved & Introduced** table (`F401`, `F841`, `SIM103`, `C419`, `DNA001` resolved) and **Function Matching** (`has_positive`, `stop`).
2. Switch to **`Decompose complex.py`** → **Compare**.
   - Point out `stock_price` complexity dropping **`11 → 3` (`−8`)** while `_discounts` and `_surcharges` appear as **Added** functions, score **`+20`**.
3. Call out the blue **Static comparison disclaimer**: *“Better static metrics do not guarantee behavioral equivalence — tests are still required.”*

## 3:30 – 4:40 | Screen 3 — Model Lab (`GET /api/evaluation`)
1. Point out the **`offline_table_only`** and **`Offline Only`** badges.
2. Walk through **Dataset & Methodology**:
   - Sandouka & Aljamaan (2023), Zenodo `10.5281/zenodo.7512516`, SHA-256 verified.
   - `894` raw rows → **`816` unique** (`78` duplicates removed before splitting), stratified **`653` train / `163` holdout**, class distribution chart computed from the confusion matrices.
3. Show the **Model Comparison** chart & table:
   - Start in **5-Fold CV Mean**: explain `majority` (`0.000` F1), `loc_50` (`0.7027` F1), and why **`decision_tree`** (`0.9070 ± 0.0277` F1, `0.8755 ± 0.0370` MCC) was selected by the pre-registered CV rule.
   - Toggle to **Held-Out Test (`n = 163`)**: show `decision_tree` (`0.8916` F1, `0.8546` MCC, `TN=117, FP=4, FN=5, TP=37`) and transparently note `random_forest` scored highest on the single holdout split (`0.9286` F1, `0.9038` MCC) without retroactively cherry-picking.
4. Scroll to **ML Prediction Lab** (*“Metric-based ML classification demonstration.”*):
   - Select an unmodified holdout example (`Example 1`, CSV line `219`, actual `0`) and click **Run Prediction** — show real `predict_proba` output matching the dataset label.
   - Select **`Example 4` (CSV line `19`, actual `1`)** and click **Run Prediction** — point out the **real false negative** (`0 — Non-smelly` predicted, `14.3%` positive probability), proving the sample was not cherry-picked and that ML models make errors.
   - Edit a feature value slightly and emphasize that the UI hides the ground-truth label for modified inputs and keeps `live_validated: false` / `live_predictions_available: false`.
5. Show the **19 offline features**, honest **Feature Importance unavailable** card, and **Known Dataset Limitations** (no project IDs, live schema blocked, 894 published rows vs 1,000 described in the 2023 paper text).

## 4:40 – 5:00 | Closing Summary
- Wrap up: *“All 40 automated backend and ML tests pass, Ruff passes cleanly, the production Vite build succeeds, and every metric and interactive Prediction Lab output comes directly from verified saved artifacts. Next steps would be obtaining source-linked extraction parity for live ML predictions and project-level GroupKFold evaluation.”*

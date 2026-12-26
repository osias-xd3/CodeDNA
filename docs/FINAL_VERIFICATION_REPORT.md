# CodeDNA — Final Verification Report (Phase 12)

**Date:** 2026-12-26  
**Branch:** `ml-compliance` (Phases 9 `6403eb4` → 10 `4684f03` → 11 `3247631`)  
**Merge Base with `main`:** `b4fd27049821dc1c7cce23e200b92f9f84a68451`  
**Verified Environment:** Arch Linux, CPython `3.14.10` (`.venv-phase4`), Node.js `v26.15.1`, npm `12.2.3`, Vite `7.3.8`, Ruff `0.17.8`, Radon `6.0.1`, scikit-learn `1.10.0`

---

## 1. Automated Verification Results

| Check | Exact Command | Actual Outcome |
|---|---|---|
| Full backend & ML suite | `.venv-phase4/bin/python -m pytest backend/tests ml/tests -q` | **`93 passed, 0 failed, 0 skipped, 1 warning`** (`2.83s`) |
| Static lint (backend + ML) | `.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests` | **`All checks passed!`** |
| Frontend production build | `npm --prefix frontend run build` | **`✓ built in 4.36s`** (`2305` modules; `index-DX9ra4FO.css` `40.79 kB`, `index-BU-iClYm.js` `837.67 kB`) |
| Secrets / hardcoded path scan | `git grep -nE "API_KEY\|SECRET_KEY\|OPENAI_\|ANTHROPIC_\|PRIVATE KEY\|ghp_\|sk-\|/home/osias"` (excluding docs/AGENTS) | **0 matches** |
| Dataset integrity | SHA-256 & MD5 on `data/raw/Python_LongMethodSmell_Dataset.csv` | `85,896 B`, SHA-256 `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`, MD5 `3d5df05e8ac70983d5f6bf95b4c53eb9` |
| All 5 `.joblib` pipelines replay | In-process replay on 163-row reused holdout | **Exact match** with `ml/artifacts/metrics.json["test"]` for all 5 models |
| Notebook structural check | JSON audit of `ml/notebooks/long_method.ipynb` | `nbformat=4.5`, `37` cells, `14` executed code cells, `0` errors, `0` empty outputs, `13` embedded PNGs |

Non-blocking warnings (left untouched intentionally):
- `StarletteDeprecationWarning` (`fastapi/testclient.py:1`): `httpx` deprecated in favor of `httpx2`.
- Vite single-chunk notice (`837.67 kB > 500 kB`, primarily Recharts).
- `sklearn 1.10.0` `FutureWarning` during training on `LogisticRegression(C=...)` and `SVC(probability=True)` (does not affect saved pipeline loading or inference).
- Clean-venv online reinstall was **not** executed in this offline sandbox; `.venv-phase4` serves as the verified working environment, and saved artifacts allow inference without retraining.

---

## 2. Part B Functional Matrix (CSV Line 19 — Actual Label `1`)

| Model ID | Positive Prob (`p`) | `t=0.00` | `t=0.25` | `t=0.50` | `t=0.75` | `t=1.00` |
|---|---:|---:|---:|---:|---:|---:|
| `decision_tree` *(default)* | `0.142857` | `1` | `0` | `0` | `0` | `0` |
| `logistic_regression` | `0.999655` | `1` | `1` | `1` | `1` | `0` |
| `random_forest` | `0.589628` | `1` | `1` | `1` | `0` | `0` |
| `knn` | `0.338815` | `1` | `1` | `0` | `0` | `0` |
| `svm` | `0.999985` | `1` | `1` | `1` | `1` | `0` |

Probability remained strictly identical across all 5 thresholds for every model (`assert len(probs) == 1` passed). Live source-code ML predictions remain **disabled** (`live_validated: false`, `live_predictions_available: false`); see [LIVE_FEATURE_VALIDATION.md](LIVE_FEATURE_VALIDATION.md).

---

## 3. Part C Verification Summary

- **Explainable AI (`explain.py`):** Exact Decision Tree path extraction verified across **163 reused holdout rows × 5 thresholds (`815` checks)** — `100%` path fidelity, `100%` leaf match, `100%` classification match, max probability reconstruction error `3.33e-7`, path lengths `2–6` (mean `4.0982`). Non-tree models explicitly return `available: false` with optional separate Decision Tree reference lookup.
- **Prediction Reliability (`reliability.py`):** 653-row training-only reference profile (`zero` holdout leakage, fixed rules: observed `[min, max]`, `1.5×IQR`, `3.0×IQR`, `±0.05` heuristic margin). Descriptive reused-holdout error rates (overall DT `9/163 = 5.52%`):
  - `outside_training_range`: `2/2` (`100.0%`, **inconclusive**, `n<20`) vs `within_training_range`: `7/161` (`4.35%`)
  - `outside_1_5x_iqr`: `5/44` (`11.36%`) vs `within_1_5x_iqr`: `4/119` (`3.36%`)
  - `extreme_3x_iqr`: `2/26` (`7.69%`) vs `not_extreme_3x_iqr`: `7/137` (`5.11%`)
  - `models_mixed`: `6/16` (`37.50%`, **inconclusive**, `n<20`) vs `models_unanimous`: `3/147` (`2.04%`)
  - `near_threshold_0_05`: `0/0` (**empty subgroup** at `t=0.50`)

---

## 4. Browser Verification Status

**Automated browser testing: NOT PERFORMED.** Chromium and Playwright are not installed in this environment, and Firefox cannot launch inside the sandbox (`CanCreateUserNamespace() clone() failure: ENOSYS`). No screenshots or visual pass claims are fabricated.

### Manual Firefox Checklist (Pending User Execution)

Start both servers in separate terminals:
```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```
Open `http://127.0.0.1:5173` in Firefox:
- [ ] **Homepage (`/`):** Hero ribbons render smoothly, nav links work, reduced-motion respected, green `API Connected` badge shown.
- [ ] **Analyzer:** Run `redundant.py` (`70`), `complex.py` (`80`), `clean.py` (`100`), `invalid.py.txt` (`—` + `PY-SYNTAX`), upload a `.py` file, test empty input error, jump to finding line, confirm ML status bar shows **ML Model** dropdown + **Threshold** slider (`0.00–1.00`) + Reset + honest notice that live source-code ML is disabled.
- [ ] **Compare:** Run both built-in pairs, test `Swap`, verify signed deltas, ambiguous duplicate disclosure, and behavioral-equivalence warning.
- [ ] **Model Lab:** Verify all 7 candidates display (incl. **K-Nearest Neighbors** & **Support Vector Machine**), toggle **Held-out test** vs **5-fold CV**, verify reused-holdout notice, inspect confusion matrices across candidates.
- [ ] **ML Prediction Lab (Part B + Part C):**
  - [ ] Select **CSV line 19** (`actual: 1`), run **Decision Tree — Default** at `0.50` → verify `0 · Non-smelly` (`14.3%`).
  - [ ] Inspect **Explainable AI — Decision Path** → 6 steps to Leaf 26 (`P=0.1429`), expand global Gini importance (`scloc=0.8781 *`).
  - [ ] Inspect **Prediction Reliability Diagnostics** → `1` feature outside `1.5×IQR`, `Mixed: 3 Long vs. 2 Clean` (spread `85.7 pp`).
  - [ ] Drag threshold slider to `0.14` → verify local flip preview to `1 · Long Method` without changing `14.3%`; click **Run prediction** to confirm via backend; reset to `0.50`.
  - [ ] Switch **ML Model** to **Support Vector Machine** and run → confirm Explainable AI reports exact paths are unavailable for SVM, click **Inspect Decision Tree reference**, confirm clearly labeled separate reference path.
- [ ] **Console & Network (DevTools `F12`):** Zero uncaught JS console errors, zero unexpected 4xx/5xx network responses.
- [ ] **Responsive viewports (`Ctrl+Shift+M`):** Check `1440×900` (desktop) and `390×844` (mobile) for overflow, readable contrast, and keyboard tab focus.

---

## 5. Defects Found & Fixed During Phase 12
- No code defects discovered (`93/93` tests, Ruff, Vite build, and 5-model replay all passed on first run).
- **Documentation drift corrected:** Updated `docs/VIVA_PREPARATION.md`, `docs/DEMO_SCRIPT.md`, `docs/INSTALLATION_GUIDE.md`, and `docs/PROJECT_REPORT.md` from Phase 8 snapshots (`40` tests, 3 models) to verified Phase 12 state (`93` tests, 5 models, Part B & Part C).

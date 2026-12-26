# Test & Audit Report (Phase 7 Baseline + Phases 9–11 Updates)

**Phase 11 Update — Part C Explainability & Reliability (`ml-compliance` branch, 2026-12-26):**

| Check | Command | Result |
|---|---|---|
| Backend & ML tests | `.venv-phase4/bin/python -m pytest backend/tests ml/tests -q` | **93 passed, 0 failed, 0 skipped, 1 warning** (`2.71s`; 81 Phase 10 + 12 new Part C tests) |
| Ruff lint (backend + ML) | `.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/advanced_eval.py ml/export_holdout_examples.py ml/tests` | **All checks passed!** |
| Frontend build | `npm --prefix frontend run build` | **Passed** (`2305` modules, `4.10s`; `index-DX9ra4FO.css` 40.79 kB, `index-BU-iClYm.js` 837.67 kB) |
| Frontend API client contract | Node mock-`fetch` check on `fetchReferenceExplanation` | **Passed** (`PART_C_CLIENT_CHECK_OK`) |
| Explainability fidelity audit | `.venv-phase4/bin/python -m ml.advanced_eval` | `163/163` path & leaf match, `815/815` threshold checks, max prob err `3.33e-7`, path len `2–6` (mean `4.10`) |
| Reliability diagnostic audit | `.venv-phase4/bin/python -m ml.advanced_eval` | Training-only profile (`n=653`); descriptive reused holdout (`n=163`, DT errors `9/163 = 5.52%`): `models_mixed` `6/16` (`37.5%`, inconclusive), `models_unanimous` `3/147` (`2.04%`), `outside_1_5x_iqr` `5/44` (`11.36%`), `outside_training_range` `2/2` (`100%`, inconclusive), `near_threshold_0_05` `0/0` (empty at `t=0.50`) |
| Browser visual verification | Manual Firefox checklist | **Pending** (automated browser unavailable) |

**Phase 10 Update — Part B Multi-Model & Threshold Controls (`ml-compliance` branch, 2026-12-26):**

| Check | Command | Result |
|---|---|---|
| Backend & ML tests | `.venv-phase4/bin/python -m pytest backend/tests ml/tests -q` | **81 passed, 0 failed, 0 skipped, 1 warning** (`2.40s`; includes 44 Phase 9 + 11 feature extractor + 26 Part B tests) |
| Ruff lint (backend + ML) | `.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/export_holdout_examples.py ml/tests` | **All checks passed!** |
| Frontend build | `npm --prefix frontend run build` | **Passed** (`2303` modules, `4.00s`; `index-BgSvsDhv.css` 38.79 kB, `index-CkTbCnNV.js` 820.97 kB) |
| Frontend API client contract | Node mock-`fetch` check on `frontend/src/api/client.js` | **Passed** (`GET /api/evaluation/models`, `model_id`/`threshold` on `/api/analyze` and `/api/evaluation/predict`, default `decision_tree`/`0.5`) |
| Live multi-model replay | `TestClient` on CSV line `19` (actual `1`) across all 5 models | `decision_tree`: `0.142857` (flips `0→1` at `0.14`), `logistic_regression`: `0.999655`, `random_forest`: `0.589628`, `knn`: `0.338815`, `svm`: `0.999985` |
| Feature compatibility audit | `docs/LIVE_FEATURE_VALIDATION.md` | 19/19 Radon identities verified; source-boundary provenance remains unavailable → `live_validated: false`, `live_predictions_available: false` |
| Browser visual verification | Manual Firefox checklist | **Pending** (not automated; Chromium/Playwright unavailable) |

**Phase 9 Update (`ml-compliance` branch, 2026-12-26):**

| Check | Command | Result |
|---|---|---|
| Backend & ML tests | `.venv-phase4/bin/python -m pytest backend/tests ml/tests -v` | **44 passed, 0 failed, 0 skipped, 1 warning** (`2.27s`) |
| Ruff lint (backend + ML) | `.venv-phase4/bin/python -m ruff check backend ml/eda.py ml/train.py ml/export_holdout_examples.py ml/tests` | **All checks passed!** |
| Frontend build (sanity) | `npm --prefix frontend run build` | **Passed** (`2303` modules, `4.19s`; `index-CVw694ts.css` 37.98 kB, `index-AjKsU4Fb.js` 814.43 kB; no frontend files modified) |
| Saved pipelines replay | `ml/tests/test_models.py` | **Exact match** on all 5 saved pipelines (`logistic_regression`, `decision_tree`, `random_forest`, `knn`, `svm`) vs. `metrics.json`, plus root `model.joblib` == `models/decision_tree.joblib` |
| EDA & disclosures | `ml/tests/test_models.py` | All 7 training-only EDA PNGs verified (`training_rows == 653`), `holdout_reused: true`, `live_validated: false`, train/holdout disjoint |
| Notebook execution | `ml/notebooks/long_method.ipynb` | 35 cells (13 code cells executed in-process in `.venv-phase4`, 10 embedded PNGs, 0 error outputs; `jupyter`/`nbconvert` not installed) |

*Historical Phase 7 baseline record follows unchanged (manual Firefox checklist remains unchecked pending user browser verification):*

---

# Phase 7 Test & Audit Report

**Date:** 2026-12-25  
**Baseline commits:** `d9f9fe9` (initial snapshot), `8e9b113` (Phase 5 backend/ML), `80b43f5` (Phase 6 frontend), `a456b8a` (Phase 7 QA), `95bbfa3` (Phase 8 docs), `763669c` (offline ML Prediction Lab)  
**Environment:** Arch Linux, CPython `3.14.10` (`.venv-phase4`), Node `v26.15.1`, npm `12.2.3`, Ruff `0.17.8`, Radon `6.0.1`, Vite `7.3.8`

---

## 1. Automated Verification Summary

| Check | Command | Result |
|---|---|---|
| Backend & ML tests | `.venv-phase4/bin/python -m pytest backend/tests ml/tests -v` | **40 passed, 0 failed, 0 skipped, 1 warning** (`1.92s`) |
| Backend & ML export lint | `.venv-phase4/bin/python -m ruff check backend ml/export_holdout_examples.py` | **All checks passed!** |
| Frontend build | `npm --prefix frontend run build` | **Passed** (`2239` modules, `3.75s`; `index-Cw-iOfyp.css` 32.90 kB, `index-DdFGdgwH.js` 760.99 kB) |
| Frontend helper unit checks | Node assertions on `frontend/src/utils/format.js` | **Passed** (`formatMetric`, `formatSignedDelta`, `maxComplexity`, `sumConfusionMatrices`, `classDistributionFromMatrix`, `physicalLineCount`) |
| Saved model replay | `joblib.load("ml/artifacts/model.joblib")` on sealed 163-row holdout | **Exact match** with `ml/artifacts/metrics.json` and `ml/artifacts/model_metadata.json` |

Non-blocking warnings:
- `StarletteDeprecationWarning` from `fastapi/testclient.py:1` (`httpx` deprecated in favor of `httpx2`).
- Vite single-chunk size warning (`760.99 kB > 500 kB`, primarily Recharts).
- `npm` `allowScripts` notice for `esbuild@0.28.2` postinstall script (Vite builds and serves cleanly via prebuilt Linux binary; protections were left enabled).

---

## 2. Live End-to-End API Audit (through Vite proxy)

Tested live Uvicorn (`127.0.0.1:8000`) + Vite dev proxy (`127.0.0.1:5173/api/*`):

| Endpoint & Case | HTTP | Observed Result | Status |
|---|---|---|---|
| `GET /` | 200 | CodeDNA HTML shell served (`src="/src/main.jsx"`) | Pass |
| `GET /api/health` | 200 | `{"status": "ok", "stage": "phase5"}` | Pass |
| `POST /api/analyze` (`clean.py`) | 200 | `status="ok"`, `health_score=100`, `0` findings, `live_predictions_available=false` | Pass |
| `POST /api/analyze` (`complex.py`) | 200 | `status="ok"`, `health_score=80`, `1` finding (`DNA002`), CC=`11` | Pass |
| `POST /api/analyze` (`redundant.py`) | 200 | `status="ok"`, `health_score=70`, `5` findings (`F401`, `F841`, `SIM103`, `C419`, `DNA001`) | Pass |
| `POST /api/analyze` (`invalid.py.txt`) | 200 | `status="invalid"`, `health_score=null`, `PY-SYNTAX` L1:24 | Pass |
| `POST /api/analyze` (`# noqa: F401`) | 200 | Inline noqa ignored; `F401` reported, `health_score=95` | Pass |
| `POST /api/analyze` (Unicode + `DNA001`) | 200 | `DNA001` reported at Unicode column `5` | Pass |
| `POST /api/analyze` (6 × CC > 10) | 200 | Score floored cleanly at `0` (`severity_counts.high=6`) | Pass |
| `POST /api/analyze` (`filename: "/etc/passwd"`) | 200 | Sanitized to `"passwd"`; disk never accessed | Pass |
| `POST /api/analyze` (empty `"   "`) | 422 | `{"detail": "Supply nonempty Python source text."}` | Pass |
| `POST /api/analyze` (>100 KiB UTF-8) | 422 | Rejected cleanly | Pass |
| `POST /api/analyze` (>5,000 lines) | 422 | Rejected cleanly | Pass |
| `POST /api/analyze` (>800 tokens/line) | 422 | Rejected cleanly | Pass |
| `POST /api/compare` (`redundant.py` → `clean.py`) | 200 | Anti-symmetric deltas verified (`delta(A,B) == -delta(B,A)`) | Pass |
| `POST /api/compare` (duplicate names / syntax error / empty) | 200 / 422 | Ambiguous names disclosed; syntax delta `null`; empty returns labeled 422 | Pass (pytest) |
| `GET /api/evaluation` | 200 | `available=true`, `status="offline_table_only"`, `selected_model="decision_tree"`, `live_validated=false`, `live_predictions_available=false`, `live_ordered_features=[]` | Pass |
| `GET /api/evaluation/examples` (port `8011`) | 200 | 6 deterministic holdout rows (`CC BY 4.0`), `live_validated=false`, `live_predictions_available=false` | Pass |
| `POST /api/evaluation/predict` (port `8011`) | 200 / 422 | All 6 holdout rows returned real Decision Tree predictions/probabilities (including real false negative at CSV line `19`); reversed key order identical; `bool` rejected `422`; missing artifact returns `503` (pytest) | Pass |
| Partial Ruff failure & missing `ml/artifacts/` | 200 | `status="partial"` preserves AST findings; missing model does not break static analysis | Pass (pytest) |
| Code execution safety | 200 | Submitted marker-file code is never executed or imported | Pass (pytest) |

---

## 3. Machine Learning Artifact Audit

Verified directly against `ml/artifacts/model.joblib`, `ml/artifacts/metrics.json`, `ml/artifacts/model_metadata.json`, and `data/raw/Python_LongMethodSmell_Dataset.csv`:

- **Dataset:** Sandouka & Aljamaan (2023), Zenodo `10.5281/zenodo.7512516`, SHA-256 `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`.
- **Samples:** `894` raw rows → **`816` unique vectors** (`78` exact duplicates removed, `0` label conflicts).
- **Split (seed `42`, stratified by class, 0 overlap confirmed):**
  - Training CV (5 folds `[131, 131, 131, 130, 130]`): **`653`** rows — Class 0: **`486`**, Class 1: **`167`**.
  - Sealed holdout test set: **`163`** rows — Class 0: **`121`**, Class 1: **`42`**.
- **Selection rule (pre-registered before viewing holdout):** Maximum 5-fold CV mean positive-class F1, then MCC, then search order.
- **Selected model:** `decision_tree` (`max_depth=6`, `min_samples_leaf=5`, `model_version=1.0.0`).
- **Environment:** Python `3.14.10`, `scikit-learn 1.10.0`, `numpy 2.5.5`, `scipy 1.18.1`, `pandas 3.1.2`, `joblib 1.6.0`, `matplotlib 3.11.2`, `threadpoolctl 3.8.0`.

### 5-Fold Training Cross-Validation (Mean ± Population SD)

| Candidate | Accuracy | Precision | Recall | F1 | MCC |
|---|---:|---:|---:|---:|---:|
| `majority` (baseline) | 0.7443 ± 0.0032 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 | 0.0000 ± 0.0000 |
| `loc_50` (baseline) | 0.7887 ± 0.0116 | 0.5493 ± 0.0161 | 0.9761 ± 0.0119 | 0.7027 ± 0.0117 | 0.6139 ± 0.0137 |
| `logistic_regression` | 0.9327 ± 0.0146 | 0.8343 ± 0.0377 | 0.9225 ± 0.0297 | 0.8755 ± 0.0250 | 0.8321 ± 0.0342 |
| **`decision_tree` (selected)** | **0.9526 ± 0.0139** | **0.9104 ± 0.0313** | **0.9043 ± 0.0344** | **0.9070 ± 0.0277** | **0.8755 ± 0.0370** |
| `random_forest` | 0.9510 ± 0.0091 | 0.8980 ± 0.0431 | 0.9162 ± 0.0349 | 0.9056 ± 0.0163 | 0.8739 ± 0.0224 |

### Sealed Held-Out Test Set (`n = 163`, matrix order `[[TN, FP], [FN, TP]]`)

| Candidate | Accuracy | Precision | Recall | F1 | MCC | Confusion Matrix |
|---|---:|---:|---:|---:|---:|---|
| `majority` (baseline) | 0.7423 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | `[[121, 0], [42, 0]]` |
| `loc_50` (baseline) | 0.7914 | 0.5556 | 0.9524 | 0.7018 | 0.6059 | `[[89, 32], [2, 40]]` |
| `logistic_regression` | 0.9448 | 0.8367 | 0.9762 | 0.9011 | 0.8680 | `[[113, 8], [1, 41]]` |
| **`decision_tree` (selected by CV)** | **0.9448** | **0.9024** | **0.8810** | **0.8916** | **0.8546** | **`[[117, 4], [5, 37]]`** |
| `random_forest` | 0.9632 | 0.9286 | 0.9286 | 0.9286 | 0.9038 | `[[118, 3], [3, 39]]` |

**Live inference status:** `scope="offline_table_only"`, `live_validated=false`, `live_predictions_available=false`. Feature extraction parity with the published CSV remains unverified (`ml/feature_schema.json` has `ordered_features: []`).

---

## 4. Defects Found & Fixed in Phase 7

1. **`StatCard.jsx` delta color tone:** Signed delta cards in Compare passed `deltaTone` without a `delta` badge pill, leaving numeric delta values uncolored (`text-ink`). Added `valueTone` prop and wired it in `ComparePage.jsx` and `AnalyzerPage.jsx` (highlighting `Max Complexity > 10`).
2. **`ComparePage.jsx` syntax-error detail & pluralization:** Snapshot summary displayed `1 findings` and omitted the `PY-SYNTAX` line/column message when a side failed to parse. Fixed singular/plural formatting and added inline located syntax feedback.
3. **`ModelLabPage.jsx` empty-CV guard & active row highlight:** Changed `!data.cv` check to `Object.keys(data.cv || {}).length === 0` and added a subtle ring highlight on the table row currently selected for the confusion matrix.

---

## 5. Known Limitations & Remaining Issues

- **Automated browser/visual testing not executed:** Chromium and Playwright are not installed in this environment (`/usr/bin/firefox` is present). No claims of automated screenshot or visual-layout verification are made.
- **Live ML predictions disabled:** Cannot verify original Radon version/AST slicing conventions against the Zenodo CSV (no source-row links or public extraction script found).
- **No project-level holdout split:** CSV lacks project/file/source identifiers; split is stratified by class only.
- **Feature importance unavailable:** Not exported in `ml/artifacts/metrics.json`; UI honestly states it is unavailable.
- **Minor non-blocking warnings:** Vite 760.99 kB chunk warning (Recharts), Starlette `httpx2` deprecation warning, and `esbuild` `allowScripts` npm notice.

---

## 6. Manual Firefox Testing Checklist (Required before submission)

Start both servers in separate terminals from `/home/osias/Projects/CODEDNA`:

```bash
.venv-phase4/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```bash
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173` in **Firefox** and verify:

- [ ] **Header & API status:** Brand mark, Analyzer / Compare / Model Lab nav, and green `API Connected` pill appear cleanly. Stop uvicorn briefly and click the pill to confirm `API Offline` state.
- [ ] **Analyzer screen:**
  - [ ] Click `redundant.py`, `complex.py`, `clean.py`, `invalid.py.txt` and run **Analyze Code**. Confirm scores (`70`, `80`, `100`, `—`), line highlights, and `PY-SYNTAX` banner.
  - [ ] Click a finding row and a function row; verify the editor scrolls/highlights the matching line.
  - [ ] Test **Findings / Recommendations** tabs and **All / High / Medium / Low** severity filters.
  - [ ] Edit code after running; confirm the amber **Source modified since last run** banner appears and line highlights clear.
  - [ ] Upload a local `.py` file via **Upload .py**; verify filename badge populates and non-`.py` files show a clean error.
  - [ ] Test **Reset**, **Clear**, empty submit error, and `Ctrl+Enter` shortcut.
  - [ ] Confirm the **ML Long Method Classification** notice states live inference is unavailable and **Open Model Lab** switches tabs.
- [ ] **Compare screen:**
  - [ ] Run **Compare** on both built-in pairs (`Clean up redundant.py` and `Decompose complex.py`). Confirm colored signed deltas (`+30`, `-5`, `stock_price` CC `11 → 3`, `_discounts`/`_surcharges` added).
  - [ ] Click **Swap**, edit one side to trigger stale warning, test `invalid.py.txt` on one side (confirm `—` deltas and inline syntax diagnostic), and confirm the behavioral-equivalence notice is visible.
  - [ ] Paste two `def dup(): return 1` functions in one editor to confirm **Ambiguous** match disclosure.
- [ ] **Model Lab screen:**
  - [ ] Confirm the **Offline Only** badge, DOI link, SHA-256, `816` unique records, `653 / 163` split, and Recharts **Class Distribution** & **Model Comparison** charts render without clipping or overlapping labels.
  - [ ] Toggle between **Held-Out Test** and **5-Fold CV Mean**; confirm table values switch between holdout metrics and CV Mean ± SD.
  - [ ] Click rows and use the dropdown to switch the **Confusion Matrix** across candidates; confirm `decision_tree` matrix shows `TN=117, FP=4, FN=5, TP=37` (test mode).
  - [ ] In **ML Prediction Lab** (*“Metric-based ML classification demonstration.”*), select Example 1 (CSV line 219, actual `0`) and run prediction → confirm `0 — Non-smelly` (`Matches label`). Select Example 4 (CSV line 19, actual `1`) and run prediction → confirm real false negative (`0 — Non-smelly`, `14.3%` positive probability, `Misclassified`). Edit any feature value → confirm ground-truth label is hidden.
  - [ ] Confirm **Feature Importance** shows the honest unavailable note and **Known Dataset Limitations** lists all 3 caveats.
- [ ] **Responsive layouts (Firefox Responsive Design Mode, `Ctrl+Shift+M`):**
  - [ ] Desktop (`1440×900`): balanced 2-column split, equal margins, no horizontal page overflow.
  - [ ] Tablet (`768×1024`): clean stacking/wrapping, readable tables with inner horizontal scroll where needed.
  - [ ] Mobile (`390×844`): mobile tab bar visible, buttons wrap neatly, charts and gauges fit within viewport, readable contrast and focus outlines when tabbing with keyboard.

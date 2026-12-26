# CodeDNA — Viva Preparation Kit (Phase 12)

Beginner-friendly, concise, and strictly grounded in the verified CodeDNA implementation (`ml-compliance` branch, `93/93` tests passing).

---

## 1. Project Introduction

- **30-second pitch:** *“CodeDNA is a local full-stack Python code health analyzer and offline machine learning study. Its live workbench safely analyzes Python text using AST, Radon, and isolated Ruff—never executing code—while its Model Lab compares five trained classifiers for Long Method detection with model selection, adjustable thresholds, exact Decision Tree explanations, and reliability diagnostics.”*
- **1-minute overview:** CodeDNA combines deterministic static analysis (finding unused imports, redundant branches, unreachable code, and high cyclomatic complexity) with a reproducible supervised ML experiment on the published Sandouka & Aljamaan (2023) Python Long Method dataset. Because the published dataset lacks source-row links and extraction scripts, live source-code ML predictions are honestly disabled (`live_validated: false`), while all five fitted pipelines can be tested interactively on real 19-feature dataset vectors inside Model Lab.
- **Problem solved:** Ad hoc code reviews miss maintainability smells, while black-box ML smell papers rarely connect transparently to developer tools.
- **Target users:** Students, Python developers, and instructors learning maintainable coding and transparent ML evaluation.
- **Why ML matters here:** A fixed `LOC >= 50` rule flags too many documented/clean methods (`32` false positives on the 163-row holdout; precision `0.5556`). Multivariate ML models combine executable line counts with Halstead complexity, cutting false positives down to `3–9`.
- **Static analysis vs. ML prediction:** Static analysis uses deterministic rules (`static-v1` score, `CC > 10`) on live source code. ML prediction uses fitted statistical pipelines on the 19 published numerical metrics.

---

## 2. Dataset Understanding

- **Source:** Sandouka & Aljamaan (2023), PeerJ CS 9:e1370, Zenodo `10.5281/zenodo.7512516` (CC BY 4.0).
- **Counts:** **894 raw rows** (`209` positive / `685` negative) → **816 unique vectors** after collapsing **78 exact duplicate rows** (`0` label conflicts).
- **Partition (`seed=42`, stratified):** **653 training** (`486` clean / `167` Long Method, 5 folds `[131, 131, 131, 130, 130]`) and **163 reused holdout** (`121` clean / `42` Long Method).
- **Target column (verbatim):** `'Experince Based '` (`1` = Long Method, `0` = Non-smelly).
- **19 numeric features:** 7 line metrics (`loc, lloc, scloc, comments, single_comments, multi_comments, blanks`) + 12 Halstead metrics (`h1, h2, n1, n2, vocabulary, length, calculated_length, volume, difficulty, effort, time, bugs`).
- **Unresolved 1,000-record gap:** The 2023 PeerJ prose states 1,000 samples (200/800), but both official mirrors publish the identical 85,896-byte / **894-row** CSV (and the authors' 2025 IJSEKE paper also reports 894). We searched public alternatives (`docs/DATASET_ALTERNATIVES.md`) and refused to use SMOTE, duplication, or synthetic rows to fake ≥1,000 rows.
- **Other limitations:** No project/file IDs (no `GroupKFold`), reused holdout split, no source-row links.

---

## 3. Machine Learning Concepts (In CodeDNA Terms)

- **Logistic Regression:** Linear model outputting log-odds converted to probabilities. Uses `StandardScaler` inside CV folds. Strong recall (`0.9762` holdout, `F1=0.9011`).
- **Decision Tree:** Learns axis-aligned `feature <= threshold` splits. Unscaled, highly interpretable (`33` nodes, depth `6`). **CV winner & default model** (`CV F1=0.9070 ± 0.0277`).
- **Random Forest:** Ensemble of 100 bagged decision trees voting together. Tightest CV variance (`SD=0.0163`) and highest reused-holdout score (`F1=0.9286`, `MCC=0.9038`).
- **K-Nearest Neighbors (KNN):** Predicts from the 5 closest training rows in scaled 19D space (`distance` weighting). Weakest recall (`0.7729` CV) because correlated size/Halstead metrics dilute Euclidean distance.
- **Support Vector Machine (SVM):** Finds a maximum-margin boundary (`linear` kernel, `C=1`, `class_weight='balanced'`, scaled inside folds). Highest CV recall (`0.9642`) and `1.0000` holdout recall (`FN=0`, `FP=9`).
- **StandardScaler:** Centers each feature to mean `0` and std `1`. Fit *strictly inside each training fold* for LR/KNN/SVM so validation statistics never leak.
- **Cross-validation (5-fold stratified):** Trains 5 times on 80% of the 653 training rows and scores on the remaining 20% to measure stability (`mean ± SD`).
- **Hyperparameter tuning:** Grid search over predefined ranges (e.g., `max_depth`, `C`, `n_neighbors`) evaluated strictly on training CV.
- **Accuracy / Precision / Recall / F1 / MCC:**
  - *Accuracy:* overall % correct (misleading under imbalance—`majority` gets `74.2%`!).
  - *Precision:* of methods flagged as Long Method, % truly positive.
  - *Recall:* of truly Long Methods, % caught.
  - *F1:* harmonic mean of Precision and Recall.
  - *MCC:* balanced correlation across all 4 confusion matrix cells (`-1` to `+1`).
- **Confusion Matrix (`[[TN, FP], [FN, TP]]`):** Counts true negatives, false positives, false negatives, and true positives. Decision Tree holdout: `[[117, 4], [5, 37]]`.
- **Overfitting:** Memorizing training noise instead of generalizing; mitigated via `max_depth=6`, `min_samples_leaf=5`, and CV.
- **Data leakage:** Letting test/validation info influence training (e.g., scaling before splitting or tuning on holdout). Prevented by deduplicating first, fitting scalers inside pipelines, and disclosing reused holdout.
- **Class imbalance:** `74.4%` clean vs `25.6%` Long Method in training; addressed with `F1`/`MCC` ranking and `class_weight='balanced'` in LR/SVM grids.
- **Classification threshold:** Cutoff applied to `P(Long Method)` (`p >= t → 1`). Lowering `t` increases recall/sensitivity; raising `t` reduces false positives.

---

## 4. Model Selection Summary

- **Why Decision Tree?** Selected before seeing holdout results by highest 5-fold training CV mean F1 (`0.9070` vs Random Forest `0.9056`, MCC `0.8755` vs `0.8739`).
- **Why not switch to Random Forest?** Random Forest scored higher on the single 163-row reused holdout (`0.9286` vs `0.8916`), but switching models based on test results is holdout snooping/cherry-picking.
- **Why accuracy isn't enough:** `majority` achieves `74.23%` accuracy by predicting `0` on everything (`F1=0`, `MCC=0`).

---

## 5. Part B & Part C Quick Summary

- **Part B:** Allowlisted 5-model loader (`decision_tree` default, mtime/size cached, `pipeline.classes_` checked), adjustable threshold (`0.00–1.00`, default `0.50`, exact `p >= t`), API endpoints `GET /api/evaluation/models` and optional `model_id`/`threshold` on `/api/analyze` & `/api/evaluation/predict`. Live source-code ML stays off because original source-row links don't exist (`docs/LIVE_FEATURE_VALIDATION.md`).
- **Part C — Feature 1 (Explainable AI):** Exact sklearn `decision_path()`/`apply()` trace from the fitted Decision Tree (`100%` fidelity across `163 × 5 = 815` checks, max prob err `3.33e-7`), global Gini importances separated from local paths, honest `available: false` for non-tree models.
- **Part C — Feature 2 (Prediction Reliability):** Three separate signals (no fake composite percentage!): (1) 653-row training-only marginal range/IQR checks, (2) 5-model agreement/disagreement at the shared threshold, (3) `±0.05` heuristic threshold sensitivity.

---

## 6. 32 Likely Viva Questions & Concise Honest Answers

1. **Why is CodeDNA divided into static analysis and ML?** Static analysis is deterministic and verified on live Python code; ML is trained on a published CSV without extraction provenance. Keeping them separate avoids misleading users.
2. **Why is `live_predictions_available` set to `false`?** We could not verify original Radon version, decorator slicing, nested-`def` rules, or trailing comments because zero row-to-source links exist (`docs/LIVE_FEATURE_VALIDATION.md`).
3. **Why does the dataset have 894 rows instead of 1,000?** Both official Zenodo and GitHub mirrors host the same 85,896-byte, 894-row CSV, and the authors' 2025 paper also reports 894. We openly report this unresolved requirement gap rather than fabricating rows.
4. **Why didn't you use SMOTE to reach 1,000 rows?** Synthetic oversampling does not create *original usable* records and cannot legitimately satisfy a minimum dataset-size requirement.
5. **Could you merge another dataset like `NatthidaW/pythoncodesmell` (360 rows)?** No: it uses SciTools Understand metrics (incompatible with Radon Halstead) and shares upstream PySmell origins with no IDs to prevent duplicate leakage.
6. **Why remove 78 duplicate rows before splitting?** Identical feature vectors split across train and holdout cause data leakage and artificially inflate test scores.
7. **Why exclude CSV row number as a feature?** All 209 positives precede all 685 negatives in the raw CSV—row order leaks the target directly.
8. **Why is the holdout marked `holdout_reused: true`?** That 163-row split was first evaluated in Phase 5; in Phases 9–11 we reused it strictly for comparison and descriptive audits, never for hyperparameter tuning.
9. **Can your split measure cross-project generalization?** No—the CSV omits repository and file identifiers, so related methods from NumPy/Django/Matplotlib/SciPy may span train and holdout.
10. **Why choose Decision Tree over Random Forest?** Pre-registered rule: highest 5-fold training CV mean F1 (`0.9070` vs `0.9056`). Switching after seeing holdout F1 (`0.9286`) would bias evaluation.
11. **What does `class_weight='balanced'` do?** Upweights minority-class errors during training so LR and SVM don't ignore Long Methods.
12. **Why didn't you scale Decision Tree or Random Forest?** Tree splits compare single features to thresholds and are invariant to monotonic scaling.
13. **Why did KNN perform worst on recall (`0.7729` CV)?** Euclidean distance in 19 strongly correlated, skewed metrics is dominated by redundant features, making minority boundary neighbors sparser.
14. **Why did linear SVM achieve `1.0000` recall on holdout?** Balanced class weighting shifts the margin to minimize missed positives, trading 9 false positives for 0 false negatives.
15. **How do you guarantee submitted Python code is never executed?** We never call `eval`, `exec`, or `import`; we use `ast.parse`, `compile(..., dont_inherit=True)` without executing bytecode, Radon, and Ruff in isolated stdin mode (`-I --isolated --no-cache`) with a 5s timeout.
16. **How is the `static-v1` health score calculated?** `max(0, 100 - 5*low - 10*medium - 20*high)` after deduplicating by exact span and `rule_id`. Maintainability Index is informational (`weight=0`).
17. **What happens if the submitted Python has a syntax error?** Status returns `"invalid"`, `health_score` is `null` (never a fake score), and `PY-SYNTAX` reports the exact line/column.
18. **How does Compare handle duplicate function names?** Matches by qualified dotted name; duplicates are flagged explicitly as `ambiguous` rather than guessed.
19. **Does a higher health score guarantee bug-free refactoring?** No—Compare explicitly displays a behavioral-equivalence disclaimer; unit tests remain required.
20. **How does `model_id` selection stay secure?** Strict allowlist of 5 IDs, metadata-resolved path checked via `is_relative_to(artifacts_dir)`, never accepting arbitrary paths or uploaded `.joblib` files.
21. **How do you ensure the positive-class probability corresponds to Long Method (`1`)?** We look up `list(pipeline.classes_).index(1)` instead of assuming index `1` blindly (tested with a reversed `[1, 0]` mock model).
22. **Does changing the classification threshold change `predict_proba`?** No—probabilities stay identical; only `1 if prob_pos >= threshold else 0` changes.
23. **How is the adjustable threshold different from `LOC >= 50`?** `LOC >= 50` is a fixed non-ML physical-line rule; the adjustable threshold slices the ML model's probability output.
24. **Why did `comments < single_comments` occur in 36 CSV rows?** Verified in Radon `6.0.1`: single-line docstrings increment `single_comments` (`1`) without incrementing `comments` (`0`).
25. **Why doesn't your Decision Tree explanation use SHAP?** Because an exact decision path from scikit-learn's native `tree_` structure is deterministic, exact (`100%` fidelity across `815` checks), and needs zero heavyweight approximations.
26. **What is the difference between local decision paths and global Gini importance?** Global importance summarizes how often/strongly each feature reduced impurity across the entire 653-row tree (`scloc=0.8781`); the local path shows the exact `2–6` splits traversed by *one* prediction.
27. **Why not explain Random Forest or SVM using the Decision Tree path?** That would be misleading—those algorithms use completely different boundaries. Instead we report `available: false` and offer a clearly labeled separate Decision Tree reference.
28. **How do you avoid data leakage in the training-distribution diagnostic?** `training_reference_profile.json` is built strictly from the 653-row training partition with predetermined fences (`[min, max]`, `1.5×IQR`, `3.0×IQR`), never tuned on holdout.
29. **Do your reliability diagnostics prove which predictions are wrong?** No. Directionally, flagged subsets had higher error rates (`models_mixed`: `37.5%` vs `2.04%`; `outside_1_5x_iqr`: `11.36%` vs `3.36%`), but small groups (`n=2`, `n=16`) are inconclusive and `near_threshold_0_05` was empty at `t=0.50`.
30. **Why don't you combine the 3 reliability signals into a single “92% reliable” score?** Combining heterogeneous heuristics without statistical calibration invents a false sense of precision.
31. **Are your model probabilities calibrated?** No formal calibration curve/Brier-score calibration was performed; probabilities are raw model estimates (`SVC` uses internal Platt scaling).
32. **How was AI assistance used in developing this project?** *(Personalize honestly before viva)* AI-assisted tooling was used to accelerate code scaffolding, test writing, debugging, and documentation drafting, while all execution outputs, metrics, artifacts, and limitations were verified against actual code runs.

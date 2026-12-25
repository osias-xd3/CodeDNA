# Viva Preparation — Questions & Answers

Concise, technically accurate answers grounded strictly in the implemented CodeDNA repository.

---

### 1. Why did you separate static analysis from ML predictions?
Static analysis (`AST`, `Radon`, `Ruff`) is deterministic and verified on live Python text, producing a rule-based heuristic score (`static-v1`). The Long Method ML classifier is trained on the published Sandouka–Aljamaan CSV without original source-row links or the authors' extraction script, so live feature parity cannot be proven. Keeping them separate avoids misrepresenting a heuristic as ML confidence or feeding mismatched features into a trained model.

### 2. Why is `live_predictions_available` set to `false`?
Our audit of both Zenodo `10.5281/zenodo.7512516` and the authors' GitHub repos (`PythonCodeSmellsDatasets`, `IJSEKE-PythonCodeSmellDetection`) found only tabular CSVs and downstream notebooks — no Radon extraction script, version, or source-span rules (decorators, nested scopes, trailing comments). Per our ML schema (`ml/feature_schema.json`), `ordered_features` stays empty until parity is verified.

### 3. Why was `decision_tree` selected instead of `random_forest`, even though Random Forest scored higher on the test set?
The selection rule was pre-registered **before** touching the holdout split: choose the model with the highest 5-fold training CV mean positive-class F1 (then MCC). On CV, `decision_tree` (`max_depth=6, min_samples_leaf=5`) narrowly led (`0.9070` vs `0.9056` F1; `0.8755` vs `0.8739` MCC). Changing the winner after seeing the test score would be test-set leakage / cherry-picking, so we keep `decision_tree` and report `random_forest`'s holdout score (`0.9286` F1, `0.9038` MCC) transparently.

### 4. What leakage risks existed in the raw dataset, and how did you handle them?
Two major risks:
1. **Row ordering:** All 209 positive rows precede all 685 negative rows, so contiguous splits or using row index would leak labels. We exclude row index and shuffle deterministically within each class (`seed=42`).
2. **Duplicate vectors:** 49 repeated feature groups produced 78 excess rows (127 total rows). Random splits could put identical vectors in both train and test. We deduplicated to 816 distinct vectors before splitting (0 label conflicts).
3. **Remaining limitation:** The CSV has no project or file identifiers, so we cannot run a project-held-out split (`GroupKFold`). Cross-project generalization is therefore unmeasured.

### 5. Why use F1 and MCC instead of Accuracy alone?
The dataset is imbalanced (~23.4% positive / ~76.6% negative after raw inspection; ~25.6% positive after deduplication). The trivial `majority` baseline achieves `0.7423` accuracy on the holdout set simply by predicting `0` for every row, yet has `0.0000` precision, recall, F1, and MCC. F1 focuses on positive-class precision/recall balance, while MCC summarizes all four confusion matrix cells fairly under imbalance.

### 6. How does `loc_50` compare to the ML models?
`loc >= 50` achieves very high recall (`0.9524` test) but poor precision (`0.5556`, `32` false positives), yielding `0.7018` F1 and `0.6059` MCC. Learned models reduce false positives sharply (`3–8` instead of `32`), raising test F1 to `0.8916–0.9286` and MCC to `0.8546–0.9038`.

### 7. How do you guarantee submitted Python code is never executed?
We never call `eval`, `exec`, or `import` on submitted text. `ast.parse` builds a syntax tree from text, `compile(..., dont_inherit=True)` checks scope rules without running bytecode, Radon inspects the AST/text, and Ruff runs via `subprocess.run([sys.executable, "-I", "-m", "ruff", ...])` reading stdin with `--isolated`, `--no-cache`, `--no-fix`, `--ignore-noqa`, no shell, and a 5-second timeout. Input limits (`100 KiB`, `5,000` lines, `800` tokens/line, `25,000` AST nodes, depth `100`) prevent parser exhaustion.

### 8. How does the `static-v1` health score work?
After deduplicating findings by `(start_line, start_column, end_line, end_column, rule_id)`, the score starts at `100` and deducts `5` per low finding, `10` per medium, and `20` per high, floored at `0`. Maintainability Index carries weight `0` (informational). If Python syntax is invalid or a tool fails, `health_score` is `null` rather than showing a misleading number.

### 9. How does Compare match functions, and what if names are duplicated?
`compare.py` matches functions by dotted lexical qualified name (`Class.method`, `outer.inner`). If a name appears once in both snapshots, it reports line-span and cyclomatic complexity deltas. Unique names are marked `added` or `removed`. Duplicate names within either snapshot are explicitly disclosed as `ambiguous` rather than guessed.

### 10. Why is `StandardScaler` placed inside a scikit-learn `Pipeline`?
Fitting the scaler inside each CV fold ensures validation-fold mean and variance never leak into training preprocessing. Tree models (`DecisionTree`, `RandomForest`) are scale-invariant and do not require scaling.

### 11. What happens if `ml/artifacts/` is deleted or `model.joblib` is missing?
`backend/app/ml/evaluation.py` catches missing/unreadable files safely. Static analysis (`/api/analyze`, `/api/compare`) continues working normally, while `/api/evaluation` returns `available: false` with `status: "unavailable"` or `"missing_artifact"`, and **Model Lab** displays **“Evaluation unavailable”** rather than crashing or showing fake numbers.

### 12. How do you know `model.joblib` matches the reported numbers?
During Phase 7 QA, we loaded `ml/artifacts/model.joblib` directly with `joblib.load`, ran `predict()` on the exact 163 sealed holdout rows from `ml/experiment_data.py`, and confirmed a bit-for-bit match with `ml/artifacts/metrics.json` (`[[117, 4], [5, 37]]`, F1 `0.891566265060241`, MCC `0.8546480774984907`).

### 13. Why aren't feature importances shown in Model Lab?
`ml/train.py` does not currently export feature importances to `metrics.json`. Rather than hardcoding or inventing weights in the frontend, Model Lab explicitly states that feature importances are not exported in the saved artifacts.

### 14. What does the behavioral-equivalence warning in Compare mean?
Static metrics measure structural properties (line count, complexity, unused names). Refactoring can improve every metric while accidentally changing edge-case runtime behavior — so passing static checks never replaces automated unit tests.

### 15. Why does the downloaded Long Method CSV have 894 rows when the 2023 PeerJ paper says 1,000?
Both official mirrors (Zenodo v1 and `hjamaan/PythonCodeSmellsDatasets`) host the exact same 85,896-byte CSV containing **894 rows** (`209` positive, `685` negative). The authors' later 2025 IJSEKE paper cites the same Zenodo record and reports `894` Long Method samples alongside `1,000` Large Class samples. Neither the PeerJ paper nor Zenodo metadata explains the 106-row difference; because `209 > 200` and our deduplication only removes `78` excess rows (`894 → 816`), it cannot be dismissed as simple duplicate removal.

### 16. How does the interactive ML Prediction Lab work without claiming live Python inference?
Model Lab loads 6 deterministically exported sealed holdout rows (`ml/artifacts/holdout_examples.json`, first 3 class-0 and first 3 class-1 sorted by CSV line number, including a real false negative at line 19). `POST /api/evaluation/predict` validates all 19 tabular features strictly (`StrictFloat | StrictInt`, exact key set, finite numbers) and executes the trusted `ml/artifacts/model.joblib` Decision Tree pipeline directly, returning real `predict` and `predict_proba` outputs with `demo_label: "Metric-based ML classification demonstration."`, `live_validated: false`, and `live_predictions_available: false`.

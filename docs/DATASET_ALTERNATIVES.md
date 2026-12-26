# Dataset Investigation & Alternatives — Python Long Method

**Phase 9 eligibility check:** Does a publicly available, independently labeled **Python Long Method** code smell dataset with **≥ 1,000 original usable records** exist that is compatible with CodeDNA's classification objective and features?

**Finding:** **No verified drop-in replacement met all criteria simultaneously.** The existing Zenodo dataset (`Python_LongMethodSmell_Dataset.csv`, **894 raw / 816 unique rows**) is preserved unchanged, and the minimum-count eligibility gap remains explicitly documented as unresolved.

*(No synthetic records, SMOTE, duplication, or incompatible target merging were used.)*

---

## Investigated Datasets & Sources

| Source | Language & Smell | Verified Size | Labeling / Provenance | Feature Compatibility | Meets ≥1,000 Usable Python Long Method? |
|---|---|---:|---|---|---|
| **Sandouka & Aljamaan (2023)** — Zenodo [`10.5281/zenodo.7512516`](https://zenodo.org/records/7512516) *(current)* | Python · Long Method | **894 raw** (816 unique; 209 pos / 685 neg) | Expert PySmell labels (CC BY 4.0); paper text states 1,000 (200/800) but both official mirrors publish 894 rows | 19 Radon line + Halstead metrics; no source-row links | **No** (894 raw, 816 deduplicated) |
| **Sandouka & Aljamaan — Large Class** (`hjamaan/PythonCodeSmellsDatasets`) | Python · Large Class | 1,000 rows | Same 2023 study | Class-level smell — **incompatible target** | **No** (wrong smell class) |
| **`jfemon8/Detecting-Code-Smells-in-Python-...`** | Python · Long Method | 85,891 B CSV | Re-hosted derivative of Zenodo 7512516 + resampled notebooks | Same Radon table (derivative, not independent) | **No** (same underlying <1,000 source) |
| **`NatthidaW/pythoncodesmell`** — `LongMethod_YesNo.csv` *(PySmell / Chen et al. base)* | Python · Long Method | **360 rows** (27 `yes` / 333 `no`, 7.5% pos) | Derived from `chenzhifei731/Pysmell` with SciTools Understand metrics | 21 Understand metrics (`CountLine`, `Cyclomatic`, `MaxNesting`, `MLOC`) + file/lineno; **incompatible** with Radon Halstead | **No** (only 360 rows, different extractor) |
| **MLCQ** (Madeyski & Lewowski, Zenodo) | **Java** · Long Method, God Class, etc. | ~15,000 samples | Human industry reviewers | Java code only — **incompatible language** | **No** (Java, not Python) |
| **DPy** (Boloori & Sharma, MSR 2025, Zenodo [`10.5281/zenodo.14279535`](https://zenodo.org/records/14279535)) | Python · Implementation/Design smells | Static tool + replication package | AST metric-threshold tool (**weak supervision**, not prebuilt human-labeled ML corpus) | JSON outputs with file paths & line numbers | **Not directly** (requires separate mining + human labeling to avoid weak-label circularity) |
| **Jebnoun et al. (MSR)** | Python / DL · Long Method, etc. | Empirical repository study | PySmell rule-based detection | Heuristic detection outputs | **Not independent human ground truth** |

---

## Key Observations

1. **Why not merge `NatthidaW` (360) with Zenodo (894)?**
   - They share overlapping upstream origins (`PySmell`), creating potential duplicate-function leakage with no identifiers in the Zenodo CSV to deduplicate against.
   - Feature extractors differ (`SciTools Understand` vs. `Radon` Halstead metrics), so columns are incompatible.
2. **Why not use DPy outputs directly as labels?**
   - Training an ML classifier on threshold-generated labels from a static tool only teaches the model to mimic those thresholds (circular supervision). Independent human annotation would be required to create a legitimate ≥1,000-row benchmark.
3. **Why not use SMOTE or oversampling?**
   - Synthetic oversampling does not increase the count of *original usable* records and must never be used to satisfy dataset-size eligibility.

---

## Recommended Path Forward (Outside Phase 9 Scope)

To satisfy both the **≥1,000 original usable records** requirement and **live source-code extraction parity**, the project would need a new source-linked, project-tagged Python corpus (e.g., ≥1,200 functions across ≥10 repositories) with independent manual/multi-rater Long Method annotations and a single versioned AST/Radon extractor, evaluated via project-level `GroupKFold`.

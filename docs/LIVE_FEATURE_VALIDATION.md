# Live Feature Extraction Validation Report (Phase 10)

**Status:** Live source-code ML inference remains **disabled** (`live_validated: false`, `live_predictions_available: false`).  
**Extractor module:** [`backend/app/analysis/features.py`](../backend/app/analysis/features.py) (Radon `6.0.1` + Python `ast`)  
**Fixture tests:** [`backend/tests/test_feature_extraction.py`](../backend/tests/test_feature_extraction.py) (`11/11` passing)

---

## 1. Executive Summary

We audited all **19** features expected by the five saved scikit-learn pipelines (`ml/artifacts/models/*.joblib`) against:
1. The raw **894-row** published CSV (`data/raw/Python_LongMethodSmell_Dataset.csv`, SHA-256 `686b26feefdbc001d0d2d43c9ee5ae476ed055501021511ac5a191572954b9a5`).
2. Mathematical identities verified across all 894 rows.
3. Radon `6.0.1` `raw.analyze()` and `metrics.h_visit()` outputs across **10 deterministic Python source fixtures**.

**Key distinction:**
- **Extractor implementation correctness:** **Verified** — all 19 metrics compute cleanly, pass every Radon accounting/Halstead identity (`0.0` error), reject non-finite values, and explicitly mark empty/zero-Halstead functions as `unavailable` rather than substituting fake zeros.
- **Semantic compatibility with the training dataset:** **Partially verified / Unverified on source-boundary rules** — mathematical formulas match the published CSV across all 894 rows, **but zero row-to-source links or original extraction scripts exist** (PeerJ CS-1370 Supplement 1 is inaccessible; author GitHub repositories contain CSVs and notebooks only).
- **Live ML inference execution:** **Kept disabled by safety gate** (`live_validated: false`, `live_predictions_available: false`).
- **Predictive validity on unseen real-world Python code:** **Unverified** — cannot be established without a source-linked, independently labeled evaluation set.

---

## 2. Empirical Evidence from the Published CSV (`n = 894`)

| Identity Tested Across All 894 CSV Rows | Max Observed Error / Count | Finding |
|---|---|---|
| `loc - (scloc + single_comments + multi_comments + blanks)` | `0.0` | Exact Radon `raw.analyze()` identity |
| `comments != single_comments` | `118` rows (`36` rows have `comments < single_comments`) | Matches Radon behavior: single-line docstrings increment `single_comments` (`1`) without incrementing `comments` (`0`) |
| `vocabulary - (h1 + h2)` | `0.0` | Exact Radon Halstead identity |
| `length - (n1 + n2)` | `0.0` | Exact Radon Halstead identity |
| `calculated_length - (h1*log2(h1) + h2*log2(h2))` | `4.36e-7` | Matches within CSV float rounding |
| `volume - length*log2(vocabulary)` | `4.92e-7` | Matches within CSV float rounding |
| `difficulty - (h1/2)*(n2/h2)` | `4.74e-9` | Matches within CSV float rounding |
| `effort - difficulty*volume` | `1.69e-5` | Matches within CSV float rounding |
| `time - effort/18` | `5.56e-7` | Matches within CSV float rounding |
| `bugs - volume/3000` | `5.00e-10` | Matches within CSV float rounding |
| Minimum `h1, h2, n1, n2` | `1.0, 1.0, 1.0, 1.0` | Zero-Halstead methods are absent from the published CSV (`149` rows have `h1=1, n1=1`) |

---

## 3. Feature Compatibility Matrix (19 Training Features)

| # | Training Feature | Dataset Definition | Live Extraction Method (`features.py`) | Compatibility Status | Evidence & Remaining Ambiguity |
|---:|---|---|---|---|---|
| 1 | `loc` | Physical lines in extracted method slice | `radon.raw.analyze(snippet).loc` | **Partially verified** | Satisfies `loc = scloc + single_comments + multi_comments + blanks` on 894/894 rows; **ambiguous** whether decorators (`@dec`), trailing blank lines, or nested `def` bodies were included in original slices |
| 2 | `lloc` | Logical lines of code | `radon.raw.analyze(snippet).lloc` | **Partially verified** | Matches Radon `raw.analyze` semantics; sensitive to decorator/nesting slicing & Radon 5.x vs 6.0.1 differences |
| 3 | `scloc` | Source code lines (Radon `sloc`) | `radon.raw.analyze(snippet).sloc` | **Partially verified** | Column renamed `sloc`→`scloc`; exact accounting match 894/894; original slice boundary unverified |
| 4 | `comments` | `#` comment lines (incl. inline) | `radon.raw.analyze(snippet).comments` | **Partially verified** | Explains `comments != single_comments` on 118 rows; original trailing-comment slicing unverified |
| 5 | `single_comments` | Comment-only lines + single-line docstrings | `radon.raw.analyze(snippet).single_comments` | **Partially verified** | Confirmed experimentally: single-line docstring yields `comments=0, single_comments=1`, explaining the 36 CSV rows where `comments < single_comments` |
| 6 | `multi_comments` | Multiline string/docstring lines (Radon `multi`) | `radon.raw.analyze(snippet).multi` | **Partially verified** | Exact accounting match 894/894; original slice/version parity unverified |
| 7 | `blanks` | Blank lines inside method (Radon `blank`) | `radon.raw.analyze(snippet).blank` | **Partially verified** | Exact accounting match 894/894; depends on slice start/end lines |
| 8 | `h1` | Distinct Halstead operators | `radon.metrics.h_visit(snippet).total.h1` | **Partially verified** | `min=1.0` in CSV vs `0` for `def noop(): pass`; original Radon version & operator visitor drift unverified |
| 9 | `h2` | Distinct Halstead operands | `radon.metrics.h_visit(snippet).total.h2` | **Partially verified** | Same zero-Halstead & Radon-version caveats as `h1` |
| 10 | `n1` | Total Halstead operators (`N1`) | `radon.metrics.h_visit(snippet).total.N1` | **Partially verified** | Exact formula matches 894/894; `149` CSV rows have `h1=n1=1`, matching Radon's narrow AST operator set |
| 11 | `n2` | Total Halstead operands (`N2`) | `radon.metrics.h_visit(snippet).total.N2` | **Partially verified** | Exact formula matches 894/894; original slice & Radon version unverified |
| 12 | `vocabulary` | `h1 + h2` | `h_visit.total.vocabulary` | **Partially verified** | `0.0` error on 894/894 CSV rows; inherits `h1, h2` boundary ambiguity |
| 13 | `length` | `n1 + n2` | `h_visit.total.length` | **Partially verified** | `0.0` error on 894/894 CSV rows; inherits `n1, n2` boundary ambiguity |
| 14 | `calculated_length` | `h1*log2(h1) + h2*log2(h2)` | `h_visit.total.calculated_length` | **Partially verified** | Max err `4.36e-7` on 894/894 CSV rows |
| 15 | `volume` | `length * log2(vocabulary)` | `h_visit.total.volume` | **Partially verified** | Max err `4.92e-7` on 894/894 CSV rows |
| 16 | `difficulty` | `(h1/2) * (n2/h2)` | `h_visit.total.difficulty` | **Partially verified** | Max err `4.74e-9` on 894/894 CSV rows |
| 17 | `effort` | `difficulty * volume` | `h_visit.total.effort` | **Partially verified** | Max err `1.69e-5` on 894/894 CSV rows |
| 18 | `time` | `effort / 18` | `h_visit.total.time` | **Partially verified** | Max err `5.56e-7` on 894/894 CSV rows |
| 19 | `bugs` | `volume / 3000` | `h_visit.total.bugs` | **Partially verified** | Max err `5.00e-10` on 894/894 CSV rows |

*None of the 19 features can be upgraded to **Verified compatible** without paired `(original_source_code, published_csv_row)` ground-truth comparisons.*

---

## 4. Deterministic Validation Fixture Results

Verified via `.venv-phase4/bin/python -m pytest backend/tests/test_feature_extraction.py -v` (`11/11` passed):

| Fixture | Span | Status | LOC | LLOC | SCLOC | Comments / Single / Multi / Blanks | `h1` / `h2` | Volume |
|---|---|---|---:|---:|---:|---|---:|---:|
| `short_simple` (`add`) | L1–L2 | `ok` | 2.0 | 2.0 | 2.0 | `0 / 0 / 0 / 0` | `1 / 2` | `4.75` |
| `empty_pass` (`noop`) | L1–L2 | `unavailable` | — | — | — | Explicitly rejected (zero Halstead counts) | `0 / 0` | — |
| `long_function` (`long_fn`) | L1–L54 | `ok` | 54.0 | 54.0 | 54.0 | `0 / 0 / 0 / 0` | `1 / 106` | `1071.89` |
| `nested_complex` (`branch`) | L1–L8 | `ok` | 8.0 | 8.0 | 8.0 | `0 / 0 / 0 / 0` | `2 / 5` | `50.53` |
| `comments_blanks` (`documented`) | L1–L9 | `ok` | 9.0 | 4.0 | 3.0 | `2 / 1 / 3 / 2` | `1 / 2` | `4.75` |
| `single_line_docstring` (`f`) | L1–L3 | `ok` | 3.0 | 3.0 | 2.0 | `0 / 1 / 0 / 0` | — | — |
| `loops` (`total`) | L1–L6 | `ok` | 6.0 | 6.0 | 6.0 | `0 / 0 / 0 / 0` | `2 / 3` | `13.93` |
| `decorated` (`include_decorators=True`) | L1–L4 | `ok` | 4.0 | 4.0 | 4.0 | `0 / 0 / 0 / 0` | `1 / 2` | `4.75` |
| `decorated` (`include_decorators=False`) | L3–L4 | `ok` | 2.0 | 2.0 | 2.0 | `0 / 0 / 0 / 0` | `1 / 2` | `4.75` |
| `multiline_expr` (`compute`) | L1–L6 | `ok` | 6.0 | 3.0 | 6.0 | `0 / 0 / 0 / 0` | `2 / 6` | `27.00` |
| `multiple_and_nested` | `outer`, `outer.inner`, `second` | `ok` | `4, 2, 2` | `4, 2, 2` | `4, 2, 2` | `0 / 0 / 0 / 0` | `2/4, 1/2, 1/2` | `15.51, 4.75, 4.75` |
| `invalid_syntax` | — | Raises `SyntaxError` | — | — | — | Handled explicitly | — | — |
| `empty_source` | — | Raises `ValueError` | — | — | — | Handled explicitly | — | — |

---

## 5. Remaining Blockers to Enable Live Inference

1. **Missing source-code provenance:** Recover PeerJ CS-1370 Supplement 1 (or obtain `(repo, commit, path, lineno)` mappings for published rows) and verify exact numeric agreement on real methods.
2. **Undocumented slicing conventions:** Confirm decorator inclusion, trailing comments, nested `def` body exclusion, and exact Radon version (5.x vs 6.0.1).
3. **Alternative long-term solution:** Build a new source-linked, project-tagged corpus (≥ 1,000 original functions across multiple repos) extracted by a single versioned AST/Radon pipeline (`backend/app/analysis/features.py`).

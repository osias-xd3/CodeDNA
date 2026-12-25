# Long Method release audit

**Decision.** The official table is available locally. Its metrics support a tabular study. CodeDNA cannot yet verify that a method submitted to the live analyzer would receive the same measurements. Schema 0.1.0 therefore selects zero features.

## What the release contains

Rana Sandouka and Hamoud Aljamaan, 2023, Zenodo v1. Only the Long Method CSV was acquired. The workspace could not resolve Zenodo over DNS. The official file was retrieved through its web text view, serialized locally, and accepted only after its bytes matched the MD5 published by Zenodo. The file is 85,896 bytes, ASCII, comma-delimited, with a header and CRLF line endings. MD5 is `3d5df05e8ac70983d5f6bf95b4c53eb9`. The schema records SHA-256. [Official record and license](https://zenodo.org/records/7512516) · [Long Method CSV](https://zenodo.org/records/7512516/files/Python_LongMethodSmell_Dataset.csv?download=1)

| Observation from the file | Result |
|---|---|
| Data rows × columns | 894 × 20 |
| Missing, nonnumeric or nonfinite cells | 0 across all 20 columns |
| Label 1 / 0 | 209 (23.38%) / 685 (76.62%) |
| Distinct numeric metric vectors | 816 |
| Repeated vectors | 49 groups covering 127 rows, 78 excess rows |
| Conflicting labels on identical vectors | 0 |
| After collapsing identical rows | 209 positive and 607 negative |
| Identifiers | No project, path, qualified name, revision, source text or line span |

The literal target header is `Experince Based ` (trailing space). The minority value 1 corresponds to smelly and 0 to non-smelly by the paper's stated minority class and sampling design. The CSV has no separate coding key. The authors describe expert PySmell labels joined by library and name. Their reported 200 positive and 800 negative examples and 18 metrics differ from this file's counts. Removing duplicates does not recover their distribution. [Paper, dataset building and Tables 1–2](https://peerj.com/articles/cs-1370.pdf)

### Investigation of 894 vs. 1,000 rows

- Both official mirrors host the **exact same 85,896-byte Long Method release**: Zenodo v1 (`doi:10.5281/zenodo.7512516`) and the author's GitHub repository (`hjamaan/PythonCodeSmellsDatasets`, `Datasets/LongMethod/Python_LongMethodSmell_Dataset.csv`). Both contain **894 data rows** (`209` positive, `685` negative).
- The authors' subsequent paper in *IJSEKE* (*Enhancing Python Code Smell Detection with Heterogeneous Ensembles*, 2025) cites the **same Zenodo record** (`zenodo.org/records/7512516`) and reports **`Long Method` as 894 samples** and **`Large Class` as 1,000 samples**.
- Neither the 2023 PeerJ article nor the Zenodo metadata explicitly documents *why* 894 rows were published instead of the paper's stated 1,000 (200/800) target. The `106`-row gap cannot be explained by our duplicate removal (`78` excess rows, `894 → 816`), and the released positive count (`209`) exceeds the paper's `200`, ruling out simple dropping of negative rows. The authoritative published Long Method file therefore has **894** raw rows (`816` unique vectors after deduplication).

## Metric compatibility

In header order, the raw fields are `loc, lloc, scloc, comments, single_comments, multi_comments, blanks`. Table 1 describes physical, logical and source lines, comments, multiline strings and blanks. The released table distinguishes two comment counts and spells its source-line column `scloc`. All 894 rows satisfy loc = scloc + single_comments + multi_comments + blanks. That checks internal accounting, but cannot identify which lines the original extractor passed to Radon.

The remaining fields are `h1, h2, n1, n2, vocabulary, length, calculated_length, volume, difficulty, effort, time, bugs`. Table 1 identifies Halstead distinct and total operator/operand counts and derived measures. These are related measurements, so a single change in the operations counted can affect several columns. Cyclomatic complexity, argument count and nesting depth have no columns in this release.

The paper identifies Radon. Source span selection matters for decorators, signature lines, trailing comments and nested definitions. Parsing an AST and rendering it back to text would lose comments and blank lines. The official CSV has no row-to-source links. Supplement 1 is listed as a source-code ZIP, but the DOI and article attachment endpoints yielded no readable archive here. Its contents, Radon version, source slicing, and treatment of nested scopes remain unverified. No pair of original source and corresponding row was available to test. [Supplement 1](https://doi.org/10.7717/peerj-cs.1370/supp-1)

## Leakage and limits

All positive rows precede all negative rows. Row number would expose the target, and a contiguous split could leave an evaluation partition with only negatives. Random row splits can separate identical vectors across folds. Group identical vectors before splitting, including vectors that become identical after feature selection. Matching vectors alone cannot establish that two functions share source code.

The paper names NumPy 1.9.2, Django 1.8.2, Matplotlib 1.4.3 and SciPy 0.16.0b2. The CSV cannot support a project-held-out split or detect copied or related functions across projects. Name-only matches within a library may be ambiguous. Keep any recovered identifiers for grouping and auditing. Exclude the label and row order from inputs and fit scaling and feature selection on training folds only. Treat the sample class balance as a sampling decision. [Dataset construction](https://peerj.com/articles/cs-1370.pdf)

## What would unblock live extraction

Obtain the authors' supplementary ZIP and inspect the extraction steps, or obtain a mapping from release rows to the exact project revision, path and function span. Compare an AST-selected source slice processed by the documented Radon routine with published values for identifiable methods. Record boundary conventions and tolerances before enabling individual features. Repeated numeric vectors cannot establish source identity.

If source provenance stays unavailable, use this CSV for an explicitly offline tabular experiment, or build a separate source-linked corpus with independent human labels and extract every metric with a single versioned implementation. Either choice changes the scope of live classification. No extractor or extractor parity test was implemented under the requested stop condition. The runnable release checks cover the actual CSV only.

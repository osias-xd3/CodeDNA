# Product design
Current UI is a simple status shell, not a working analyzer.

Planned navigation: Analyze, Compare, Evaluation. Use a neutral slate palette with restrained blue actions, system typography and monospace code. Desktop uses an input/results split; mobile stacks panels. Prefer native labeled controls and a textarea to a heavy editor dependency.

Analyze: paste source or load one .py file, filename display, Analyze action, clear loading/error states. File loading populates editable text; validate extension, UTF-8 and byte limit. Findings list supports line navigation and tool/severity filters. Present heuristic score with penalty breakdown separately from supervised predictions. Show recommendation rationale and affected lines.

Compare: independent Before and After editors, one compare action, side-by-side metrics and signed deltas. Explain that improvement in score does not establish behavioral equivalence. Do not generate after-code automatically.

Evaluation: dataset provenance, sample/class counts, split methodology, baseline/model metrics, confusion matrix chart and accessible table. Show model/feature versions. If artifacts are absent, show “Evaluation unavailable”; never use example numeric charts as real evidence.

Accessibility: visible focus, keyboard navigation, labeled inputs, status announcements, sufficient contrast and textual severity indicators. Preserve source after errors; suppress stale results after edits. Distinguish empty, loading, invalid syntax, tool failure and ML unavailable states. A missing model must not hide successful static analysis.

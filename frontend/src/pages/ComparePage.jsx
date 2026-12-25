import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  GitCompareArrows,
  Loader2,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { compareCode } from '../api/client.js';
import CodeEditor from '../components/CodeEditor.jsx';
import NoticeBanner from '../components/NoticeBanner.jsx';
import SeverityBadge from '../components/SeverityBadge.jsx';
import StatCard from '../components/StatCard.jsx';
import { COMPARE_EXAMPLES } from '../data/examples.js';
import {
  formatSignedDelta,
  maxComplexity,
  readPythonFile,
} from '../utils/format.js';

const DEFAULT_PAIR = COMPARE_EXAMPLES[0];

function scoreDeltaTone(delta, lowerIsBetter = false) {
  if (delta === null || delta === undefined || delta === 0) return 'neutral';
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  return improved ? 'positive' : 'negative';
}

function diffFindingsByRule(beforeResult, afterResult) {
  if (beforeResult.status === 'invalid' || afterResult.status === 'invalid') return [];
  const beforeMap = new Map();
  const afterMap = new Map();
  for (const f of beforeResult.findings || []) {
    const entry = beforeMap.get(f.rule_id) || { count: 0, severity: f.severity, lines: [] };
    entry.count += 1;
    entry.lines.push(f.start_line);
    beforeMap.set(f.rule_id, entry);
  }
  for (const f of afterResult.findings || []) {
    const entry = afterMap.get(f.rule_id) || { count: 0, severity: f.severity, lines: [] };
    entry.count += 1;
    entry.lines.push(f.start_line);
    afterMap.set(f.rule_id, entry);
  }
  const rules = Array.from(new Set([...beforeMap.keys(), ...afterMap.keys()])).sort();
  return rules.map((rule_id) => {
    const b = beforeMap.get(rule_id) || { count: 0, severity: afterMap.get(rule_id)?.severity, lines: [] };
    const a = afterMap.get(rule_id) || { count: 0, severity: b.severity, lines: [] };
    return {
      rule_id,
      severity: a.severity || b.severity,
      beforeCount: b.count,
      afterCount: a.count,
      delta: a.count - b.count,
      beforeLines: b.lines,
      afterLines: a.lines,
    };
  });
}

export default function ComparePage() {
  const [before, setBefore] = useState(DEFAULT_PAIR.before);
  const [after, setAfter] = useState(DEFAULT_PAIR.after);
  const [beforeFilename, setBeforeFilename] = useState(DEFAULT_PAIR.beforeFilename);
  const [afterFilename, setAfterFilename] = useState(DEFAULT_PAIR.afterFilename);
  const [activePairId, setActivePairId] = useState(DEFAULT_PAIR.id);
  const [submittedSnapshot, setSubmittedSnapshot] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const beforeFileRef = useRef(null);
  const afterFileRef = useRef(null);

  const isStale =
    comparison !== null &&
    submittedSnapshot !== null &&
    (submittedSnapshot.before !== before || submittedSnapshot.after !== after);

  const handleCompare = async () => {
    setError(null);
    if (!before.trim() || !after.trim()) {
      setError('Both Original and Revised editors must contain Python source code.');
      return;
    }
    setLoading(true);
    try {
      const data = await compareCode({
        before,
        after,
        before_filename: beforeFilename || null,
        after_filename: afterFilename || null,
      });
      setComparison(data);
      setSubmittedSnapshot({ before, after });
    } catch (err) {
      setError(err.message || 'Comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadPair = (pair) => {
    setBefore(pair.before);
    setAfter(pair.after);
    setBeforeFilename(pair.beforeFilename);
    setAfterFilename(pair.afterFilename);
    setActivePairId(pair.id);
    setComparison(null);
    setSubmittedSnapshot(null);
    setError(null);
  };

  const handleSwap = () => {
    setBefore(after);
    setAfter(before);
    setBeforeFilename(afterFilename);
    setAfterFilename(beforeFilename);
    setComparison(null);
    setSubmittedSnapshot(null);
  };

  const handleReset = () => {
    const pair = COMPARE_EXAMPLES.find((p) => p.id === activePairId) || DEFAULT_PAIR;
    handleLoadPair(pair);
  };

  const handleClear = () => {
    setBefore('');
    setAfter('');
    setBeforeFilename(null);
    setAfterFilename(null);
    setComparison(null);
    setSubmittedSnapshot(null);
    setError(null);
  };

  const handleUpload = (side) => async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const loaded = await readPythonFile(file);
      if (side === 'before') {
        setBefore(loaded.code);
        setBeforeFilename(loaded.filename);
      } else {
        setAfter(loaded.code);
        setAfterFilename(loaded.filename);
      }
      setActivePairId(null);
      setComparison(null);
      setSubmittedSnapshot(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const maxCcDelta = useMemo(() => {
    if (!comparison) return null;
    const bMax = maxComplexity(comparison.before?.functions);
    const aMax = maxComplexity(comparison.after?.functions);
    if (bMax === null || aMax === null) return null;
    return aMax - bMax;
  }, [comparison]);

  const ruleDiffs = useMemo(() => {
    if (!comparison) return [];
    return diffFindingsByRule(comparison.before, comparison.after);
  }, [comparison]);

  const fnComp = comparison?.function_comparison;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-ink-dim mr-1">
            Pairs
          </span>
          {COMPARE_EXAMPLES.map((pair) => {
            const active =
              activePairId === pair.id && before === pair.before && after === pair.after;
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => handleLoadPair(pair)}
                title={pair.summary}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-accent/60 bg-accent-dim text-accent'
                    : 'border-border bg-surface-inset text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {pair.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-inset px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            Swap
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-inset px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-inset px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-critical/50 hover:text-critical transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
          <button
            type="button"
            onClick={handleCompare}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-canvas hover:brightness-110 active:translate-y-px disabled:opacity-60 transition cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Comparing…
              </>
            ) : (
              <>
                <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                Compare
              </>
            )}
          </button>
        </div>
      </div>

      <NoticeBanner variant="info" title="Static comparison disclaimer">
        Improved static scores, lower complexity, or fewer lint findings do{' '}
        <strong className="text-ink">not</strong> guarantee behavioral equivalence or correctness.
        Verify refactored code with your test suite.
      </NoticeBanner>

      {error && (
        <NoticeBanner variant="critical" title="Comparison error">
          {error}
        </NoticeBanner>
      )}

      {/* Side-by-side editors */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">Original (Before)</span>
            <div>
              <input
                ref={beforeFileRef}
                type="file"
                accept=".py,.py.txt,text/x-python"
                onChange={handleUpload('before')}
                className="hidden"
                aria-label="Upload original Python file"
              />
              <button
                type="button"
                onClick={() => beforeFileRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                Upload .py
              </button>
            </div>
          </div>
          <CodeEditor
            id="compare-before"
            label="Original"
            value={before}
            onChange={setBefore}
            onSubmitShortcut={handleCompare}
            findings={isStale ? [] : comparison?.before?.findings || []}
            filename={beforeFilename}
            heightClass="h-[310px]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-muted">Revised (After)</span>
            <div>
              <input
                ref={afterFileRef}
                type="file"
                accept=".py,.py.txt,text/x-python"
                onChange={handleUpload('after')}
                className="hidden"
                aria-label="Upload revised Python file"
              />
              <button
                type="button"
                onClick={() => afterFileRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline cursor-pointer"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                Upload .py
              </button>
            </div>
          </div>
          <CodeEditor
            id="compare-after"
            label="Revised"
            value={after}
            onChange={setAfter}
            onSubmitShortcut={handleCompare}
            findings={isStale ? [] : comparison?.after?.findings || []}
            filename={afterFilename}
            heightClass="h-[310px]"
          />
        </div>
      </div>

      {/* Results */}
      {isStale && (
        <NoticeBanner variant="warning" title="Inputs modified since last comparison">
          Click Compare to refresh deltas and function matching.
        </NoticeBanner>
      )}

      {!comparison && !loading && (
        <div className="rounded-lg border border-dashed border-border-strong bg-surface/50 p-8 text-center text-xs text-ink-muted">
          Click <strong className="text-ink">Compare</strong> to evaluate both snapshots and inspect
          signed metric deltas, resolved/introduced findings, and qualified-name function matches.
        </div>
      )}

      {comparison && (
        <div className="space-y-5">
          {/* Side-by-side snapshot summary */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              { title: 'Original Snapshot', data: comparison.before },
              { title: 'Revised Snapshot', data: comparison.after },
            ].map(({ title, data }) => (
              <div
                key={title}
                className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface px-4 py-3"
              >
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-ink-dim">{title}</p>
                  <p className="font-mono text-xs text-ink-muted">
                    status:{' '}
                    <span
                      className={
                        data.status === 'ok'
                          ? 'text-success'
                          : data.status === 'invalid'
                            ? 'text-critical'
                            : 'text-warning'
                      }
                    >
                      {data.status}
                    </span>{' '}
                    · {data.lines_of_code} LOC ·{' '}
                    {data.findings
                      ? `${data.findings.length} ${data.findings.length === 1 ? 'finding' : 'findings'}`
                      : '—'}
                  </p>
                  {data.status === 'invalid' && data.findings?.[0] && (
                    <p className="font-mono text-[11px] text-critical">
                      L{data.findings[0].start_line}:{data.findings[0].start_column}{' '}
                      {data.findings[0].description}
                    </p>
                  )}
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-2xl font-semibold text-ink">
                    {data.health_score ?? '—'}
                  </span>
                  <span className="block text-[10px] uppercase text-ink-dim">static score</span>
                </div>
              </div>
            ))}
          </div>

          {/* Signed Deltas */}
          <section className="space-y-2.5" aria-label="Signed metric deltas">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Signed Metric Deltas (After − Before)
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <StatCard
                label="Health Score Δ"
                value={formatSignedDelta(comparison.deltas.health_score)}
                valueTone={scoreDeltaTone(comparison.deltas.health_score)}
                sublabel={
                  comparison.deltas.health_score === null ? 'Unavailable' : 'Higher is healthier'
                }
              />
              <StatCard
                label="Findings Δ"
                value={formatSignedDelta(comparison.deltas.finding_count)}
                valueTone={scoreDeltaTone(comparison.deltas.finding_count, true)}
                sublabel={
                  comparison.deltas.finding_count === null ? 'Unavailable' : 'Lower is fewer'
                }
              />
              <StatCard
                label="Max CC Δ"
                value={formatSignedDelta(maxCcDelta)}
                valueTone={scoreDeltaTone(maxCcDelta, true)}
                sublabel={maxCcDelta === null ? 'Unavailable' : 'Cyclomatic max'}
              />
              <StatCard
                label="Lines of Code Δ"
                value={formatSignedDelta(comparison.deltas.lines_of_code)}
                valueTone="neutral"
                sublabel="Physical LOC"
              />
              <StatCard
                label="Functions Δ"
                value={formatSignedDelta(comparison.deltas.function_count)}
                valueTone="neutral"
                sublabel="Total defs"
              />
              <StatCard
                label="Maintainability Δ"
                value={formatSignedDelta(comparison.deltas.maintainability_index, 2)}
                valueTone={scoreDeltaTone(comparison.deltas.maintainability_index)}
                sublabel={
                  comparison.deltas.maintainability_index === null ? 'Unavailable' : 'Radon MI'
                }
              />
            </div>

            {comparison.deltas.severity_counts && (
              <div className="grid grid-cols-3 gap-3">
                {['high', 'medium', 'low'].map((level) => {
                  const b = comparison.before.severity_counts?.[level] ?? 0;
                  const a = comparison.after.severity_counts?.[level] ?? 0;
                  const d = comparison.deltas.severity_counts[level];
                  return (
                    <div
                      key={level}
                      className="flex items-center justify-between rounded-lg border border-border bg-surface px-3.5 py-2.5 text-xs"
                    >
                      <SeverityBadge severity={level} />
                      <span className="font-mono tabular-nums text-ink-muted">
                        {b} → {a}{' '}
                        <span
                          className={
                            d < 0
                              ? 'text-success font-semibold'
                              : d > 0
                                ? 'text-critical font-semibold'
                                : 'text-ink-dim'
                          }
                        >
                          ({formatSignedDelta(d)})
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Findings Resolved / Introduced */}
          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-4 py-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Findings Resolved &amp; Introduced (by rule)
              </h2>
            </div>
            {ruleDiffs.length === 0 ? (
              <p className="p-4 text-xs text-ink-muted">
                {comparison.before.status === 'invalid' || comparison.after.status === 'invalid'
                  ? 'Rule comparison unavailable when either snapshot contains invalid Python syntax.'
                  : 'Neither snapshot reported static findings.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-inset text-[11px] uppercase tracking-wider text-ink-dim">
                    <tr>
                      <th className="px-4 py-2 font-medium">Rule</th>
                      <th className="px-3 py-2 font-medium">Severity</th>
                      <th className="px-3 py-2 font-medium">Before</th>
                      <th className="px-3 py-2 font-medium">After</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium text-right">Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono tabular-nums">
                    {ruleDiffs.map((row) => {
                      const statusLabel =
                        row.delta < 0
                          ? 'Resolved'
                          : row.delta > 0
                            ? 'Introduced'
                            : 'Unchanged';
                      return (
                        <tr key={row.rule_id}>
                          <td className="px-4 py-2 font-semibold text-ink">{row.rule_id}</td>
                          <td className="px-3 py-2">
                            <SeverityBadge severity={row.severity} />
                          </td>
                          <td className="px-3 py-2 text-ink-muted">
                            {row.beforeCount}
                            {row.beforeLines.length > 0 && (
                              <span className="text-ink-dim ml-1">
                                (L{row.beforeLines.join(', L')})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-ink-muted">
                            {row.afterCount}
                            {row.afterLines.length > 0 && (
                              <span className="text-ink-dim ml-1">
                                (L{row.afterLines.join(', L')})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={
                                row.delta < 0
                                  ? 'text-success'
                                  : row.delta > 0
                                    ? 'text-critical'
                                    : 'text-ink-dim'
                              }
                            >
                              {statusLabel}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right font-semibold text-ink">
                            {formatSignedDelta(row.delta)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Function Matching */}
          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Function Matching (qualified name)
              </h2>
              {fnComp && (
                <div className="flex flex-wrap gap-3 font-mono text-[11px] text-ink-dim tabular-nums">
                  <span>matched: {fnComp.matched.length}</span>
                  <span>added: {fnComp.added.length}</span>
                  <span>removed: {fnComp.removed.length}</span>
                  <span className={fnComp.ambiguous.length > 0 ? 'text-warning' : ''}>
                    ambiguous: {fnComp.ambiguous.length}
                  </span>
                </div>
              )}
            </div>

            {!fnComp ||
            (fnComp.matched.length === 0 &&
              fnComp.added.length === 0 &&
              fnComp.removed.length === 0 &&
              fnComp.ambiguous.length === 0) ? (
              <p className="p-4 text-xs text-ink-muted">
                {comparison.before.status === 'invalid' || comparison.after.status === 'invalid'
                  ? 'Function matching is unavailable when either snapshot has syntax errors.'
                  : 'No functions detected in either snapshot.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-inset text-[11px] uppercase tracking-wider text-ink-dim">
                    <tr>
                      <th className="px-4 py-2 font-medium">Qualified Name</th>
                      <th className="px-3 py-2 font-medium">Match</th>
                      <th className="px-3 py-2 font-medium">Span (Before → After)</th>
                      <th className="px-3 py-2 font-medium text-right">Span Δ</th>
                      <th className="px-4 py-2 font-medium text-right">CC (Before → After)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono tabular-nums">
                    {fnComp.matched.map((item) => {
                      const bSpan = item.before.end_line - item.before.start_line + 1;
                      const aSpan = item.after.end_line - item.after.start_line + 1;
                      return (
                        <tr key={`matched-${item.name}`}>
                          <td className="px-4 py-2 text-ink">{item.name}</td>
                          <td className="px-3 py-2 text-accent">Matched</td>
                          <td className="px-3 py-2 text-ink-muted">
                            {bSpan}L → {aSpan}L
                          </td>
                          <td className="px-3 py-2 text-right text-ink">
                            {formatSignedDelta(item.delta.line_span)}
                          </td>
                          <td className="px-4 py-2 text-right text-ink">
                            {item.before.cyclomatic_complexity ?? '—'} →{' '}
                            {item.after.cyclomatic_complexity ?? '—'}{' '}
                            <span
                              className={
                                item.delta.cyclomatic_complexity < 0
                                  ? 'text-success'
                                  : item.delta.cyclomatic_complexity > 0
                                    ? 'text-critical'
                                    : 'text-ink-dim'
                              }
                            >
                              ({formatSignedDelta(item.delta.cyclomatic_complexity)})
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {fnComp.added.map((fn) => (
                      <tr key={`added-${fn.name}-${fn.start_line}`}>
                        <td className="px-4 py-2 text-ink">{fn.name}</td>
                        <td className="px-3 py-2 text-success">Added</td>
                        <td className="px-3 py-2 text-ink-muted">
                          — → {fn.end_line - fn.start_line + 1}L
                        </td>
                        <td className="px-3 py-2 text-right text-ink-dim">—</td>
                        <td className="px-4 py-2 text-right text-ink">
                          — → {fn.cyclomatic_complexity ?? '—'}
                        </td>
                      </tr>
                    ))}
                    {fnComp.removed.map((fn) => (
                      <tr key={`removed-${fn.name}-${fn.start_line}`}>
                        <td className="px-4 py-2 text-ink">{fn.name}</td>
                        <td className="px-3 py-2 text-critical">Removed</td>
                        <td className="px-3 py-2 text-ink-muted">
                          {fn.end_line - fn.start_line + 1}L → —
                        </td>
                        <td className="px-3 py-2 text-right text-ink-dim">—</td>
                        <td className="px-4 py-2 text-right text-ink">
                          {fn.cyclomatic_complexity ?? '—'} → —
                        </td>
                      </tr>
                    ))}
                    {fnComp.ambiguous.map((item) => (
                      <tr key={`ambig-${item.name}`}>
                        <td className="px-4 py-2 text-ink">{item.name}</td>
                        <td className="px-3 py-2 text-warning">Ambiguous</td>
                        <td className="px-3 py-2 text-ink-muted" colSpan={3}>
                          {item.before_count} definition(s) before vs {item.after_count} after —
                          cannot match unambiguously.
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {comparison.note && (
            <p className="text-[11px] text-ink-dim">
              Backend note: {comparison.note} · MI delta precision shown to 2 decimals.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import { useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Loader2, RotateCcw, Trash2, Upload } from 'lucide-react';
import { compareCode } from '../api/client.js';
import AnimatedButton from '../components/AnimatedButton.jsx';
import CodeEditor from '../components/CodeEditor.jsx';
import MetricDisplay from '../components/MetricDisplay.jsx';
import NoticeBanner from '../components/NoticeBanner.jsx';
import SeverityBadge from '../components/SeverityBadge.jsx';
import TechnicalTable from '../components/TechnicalTable.jsx';
import { COMPARE_EXAMPLES } from '../data/examples.js';
import { formatSignedDelta, maxComplexity, readPythonFile } from '../utils/format.js';

const DEFAULT_PAIR = COMPARE_EXAMPLES[0];

function deltaTone(delta, lowerIsBetter = false) {
  if (delta === null || delta === undefined || delta === 0) return 'muted';
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  return improved ? 'ok' : 'err';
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

  const deltaItems = useMemo(() => {
    if (!comparison) return [];
    const d = comparison.deltas;
    return [
      {
        label: 'Score Δ',
        value: formatSignedDelta(d.health_score),
        animateNumber: d.health_score,
        tone: deltaTone(d.health_score),
        hint:
          d.health_score === null
            ? 'Unavailable'
            : `${comparison.before.health_score} → ${comparison.after.health_score}`,
      },
      {
        label: 'Findings Δ',
        value: formatSignedDelta(d.finding_count),
        animateNumber: d.finding_count,
        tone: deltaTone(d.finding_count, true),
      },
      {
        label: 'Max CC Δ',
        value: formatSignedDelta(maxCcDelta),
        animateNumber: maxCcDelta,
        tone: deltaTone(maxCcDelta, true),
      },
      {
        label: 'LOC Δ',
        value: formatSignedDelta(d.lines_of_code),
        animateNumber: d.lines_of_code,
        tone: 'muted',
      },
      {
        label: 'Functions Δ',
        value: formatSignedDelta(d.function_count),
        animateNumber: d.function_count,
        tone: 'muted',
      },
      {
        label: 'MI Δ',
        value: formatSignedDelta(d.maintainability_index, 2),
        animateNumber: d.maintainability_index,
        digits: 2,
        tone: deltaTone(d.maintainability_index),
      },
    ];
  }, [comparison, maxCcDelta]);

  const fnComp = comparison?.function_comparison;

  const syntaxLine = (snap) =>
    !isStale && snap?.status === 'invalid' && snap.findings?.[0]
      ? `Syntax error L${snap.findings[0].start_line}:${snap.findings[0].start_column} — ${snap.findings[0].description}`
      : null;

  const uploadBtn = (side, refObj, aria) => (
    <>
      <input
        ref={refObj}
        type="file"
        accept=".py,.py.txt,text/x-python"
        onChange={handleUpload(side)}
        className="hidden"
        aria-label={aria}
      />
      <button
        type="button"
        onClick={() => refObj.current?.click()}
        className="inline-flex items-center gap-1 text-[11.5px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
      >
        <Upload className="h-3 w-3" aria-hidden="true" />
        Upload .py
      </button>
    </>
  );

  return (
    <div className="flex flex-1 flex-col">
      {/* Compact comparison toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-5 py-2 lg:px-8">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1.5 text-[11.5px] text-ink-dim">Pairs</span>
          {COMPARE_EXAMPLES.map((pair) => {
            const active =
              activePairId === pair.id && before === pair.before && after === pair.after;
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => handleLoadPair(pair)}
                title={pair.summary}
                className={`rounded-[2px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-elevated text-ink ring-1 ring-inset ring-border-strong'
                    : 'text-ink-dim hover:bg-hover hover:text-ink-muted'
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
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[12px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            Swap
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[12px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-2 py-1 text-[12px] text-ink-muted hover:text-err transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
          <div className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          <AnimatedButton size="sm" onClick={handleCompare} disabled={loading}>
            {loading ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Comparing…
              </span>
            ) : (
              'Compare'
            )}
          </AnimatedButton>
        </div>
      </div>

      <div className="border-b border-border bg-bg px-5 py-1.5 text-[11.5px] text-ink-dim lg:px-8">
        Metric and score deltas measure structure only — they do not establish behavioral equivalence
        or correctness.
      </div>

      {error && (
        <NoticeBanner variant="critical" title="Comparison error" className="border-b border-border">
          {error}
        </NoticeBanner>
      )}

      {/* Side-by-side editors */}
      <div className="grid grid-cols-1 border-b border-border lg:grid-cols-2 lg:divide-x divide-border">
        <div className="border-b border-border lg:border-b-0">
          <CodeEditor
            id="compare-before"
            label="Original"
            value={before}
            onChange={setBefore}
            onSubmitShortcut={handleCompare}
            findings={isStale ? [] : comparison?.before?.findings || []}
            filename={beforeFilename}
            headerActions={uploadBtn('before', beforeFileRef, 'Upload original Python file')}
            headerError={syntaxLine(comparison?.before)}
            heightClass="h-[310px]"
          />
        </div>
        <CodeEditor
          id="compare-after"
          label="Revised"
          value={after}
          onChange={setAfter}
          onSubmitShortcut={handleCompare}
          findings={isStale ? [] : comparison?.after?.findings || []}
          filename={afterFilename}
          headerActions={uploadBtn('after', afterFileRef, 'Upload revised Python file')}
          headerError={syntaxLine(comparison?.after)}
          heightClass="h-[310px]"
        />
      </div>

      {isStale && (
        <NoticeBanner variant="warning" title="Inputs modified" className="border-b border-border">
          Deltas below reflect the previous snapshot. Click Compare to refresh.
        </NoticeBanner>
      )}

      {!comparison && !loading && (
        <div className="flex flex-1 items-center justify-center px-6 py-12 text-[13px] text-ink-dim">
          Click <span className="mx-1 font-medium text-ink">Compare</span> to inspect signed metric
          deltas, resolved and introduced rules, and qualified-name function matches.
        </div>
      )}

      {comparison && (
        <div className="flex flex-1 flex-col bg-surface/40">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-2.5 text-[12px] lg:px-8">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 font-mono tabular-nums">
              <span>
                <span className="font-sans text-ink-dim mr-2">Score</span>
                <span className="text-ink-muted">{comparison.before.health_score ?? '—'}</span>
                <span className="mx-1.5 text-ink-dim">→</span>
                <span className="text-ink font-medium">{comparison.after.health_score ?? '—'}</span>
              </span>
              <span>
                <span className="font-sans text-ink-dim mr-2">Findings</span>
                <span className="text-ink-muted">
                  {comparison.before.findings?.length ?? '—'}
                </span>
                <span className="mx-1.5 text-ink-dim">→</span>
                <span className="text-ink font-medium">
                  {comparison.after.findings?.length ?? '—'}
                </span>
              </span>
            </div>

            {comparison.deltas.severity_counts && (
              <div className="flex items-center gap-4 font-mono text-[11px] tabular-nums">
                {['high', 'medium', 'low'].map((level) => {
                  const b = comparison.before.severity_counts?.[level] ?? 0;
                  const a = comparison.after.severity_counts?.[level] ?? 0;
                  const d = comparison.deltas.severity_counts[level];
                  return (
                    <span key={level} className="inline-flex items-center gap-1.5">
                      <SeverityBadge severity={level} compact />
                      <span className="text-ink-muted">
                        {b}→{a}
                      </span>
                      <span className={d < 0 ? 'text-ok' : d > 0 ? 'text-err' : 'text-ink-dim'}>
                        ({formatSignedDelta(d)})
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <MetricDisplay items={deltaItems} />

          {/* Aligned side-by-side tables */}
          <div className="grid flex-1 grid-cols-1 xl:grid-cols-2 xl:divide-x divide-border">
            <section className="border-b border-border xl:border-b-0">
              <div className="flex h-10 items-center justify-between border-b border-border bg-surface px-5 lg:px-8">
                <h2 className="text-[12.5px] font-medium text-ink">Rule changes</h2>
                <span className="font-mono text-[11px] text-ink-dim tabular-nums">
                  {ruleDiffs.length} {ruleDiffs.length === 1 ? 'rule' : 'rules'}
                </span>
              </div>
              {ruleDiffs.length === 0 ? (
                <p className="px-5 py-6 text-[12.5px] text-ink-dim lg:px-8">
                  {comparison.before.status === 'invalid' || comparison.after.status === 'invalid'
                    ? 'Unavailable when either snapshot contains syntax errors.'
                    : 'No static findings in either snapshot.'}
                </p>
              ) : (
                <TechnicalTable
                  className="border-0"
                  headers={[
                    { label: 'Rule', className: 'px-5 lg:px-8' },
                    { label: 'Sev', className: 'px-3' },
                    { label: 'Before', className: 'px-3' },
                    { label: 'After', className: 'px-3' },
                    { label: 'Δ', align: 'right', className: 'px-5 lg:px-8' },
                  ]}
                >
                  {ruleDiffs.map((row) => (
                    <tr key={row.rule_id} className="hover:bg-hover transition-colors">
                      <td className="px-5 py-2.5 text-ink font-medium lg:px-8">{row.rule_id}</td>
                      <td className="px-3 py-2.5">
                        <SeverityBadge severity={row.severity} compact />
                      </td>
                      <td className="px-3 py-2.5 text-ink-muted">
                        {row.beforeCount}
                        {row.beforeLines.length > 0 && (
                          <span className="ml-1 text-ink-dim">(L{row.beforeLines.join(',')})</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-ink-muted">
                        {row.afterCount}
                        {row.afterLines.length > 0 && (
                          <span className="ml-1 text-ink-dim">(L{row.afterLines.join(',')})</span>
                        )}
                      </td>
                      <td
                        className={`px-5 py-2.5 text-right font-medium lg:px-8 ${
                          row.delta < 0 ? 'text-ok' : row.delta > 0 ? 'text-err' : 'text-ink-dim'
                        }`}
                      >
                        {formatSignedDelta(row.delta)}
                      </td>
                    </tr>
                  ))}
                </TechnicalTable>
              )}
            </section>

            <section>
              <div className="flex h-10 items-center justify-between gap-2 border-b border-border bg-surface px-5 lg:px-8">
                <h2 className="text-[12.5px] font-medium text-ink">Function matching</h2>
                {fnComp && (
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-ink-dim">
                    <span>={fnComp.matched.length}</span>
                    <span className={fnComp.added.length > 0 ? 'text-ok' : ''}>
                      +{fnComp.added.length}
                    </span>
                    <span className={fnComp.removed.length > 0 ? 'text-err' : ''}>
                      −{fnComp.removed.length}
                    </span>
                    <span className={fnComp.ambiguous.length > 0 ? 'text-warn' : ''}>
                      ?{fnComp.ambiguous.length}
                    </span>
                  </div>
                )}
              </div>

              {!fnComp ||
              (fnComp.matched.length === 0 &&
                fnComp.added.length === 0 &&
                fnComp.removed.length === 0 &&
                fnComp.ambiguous.length === 0) ? (
                <p className="px-5 py-6 text-[12.5px] text-ink-dim lg:px-8">
                  {comparison.before.status === 'invalid' || comparison.after.status === 'invalid'
                    ? 'Unavailable when either snapshot contains syntax errors.'
                    : 'No functions detected in either snapshot.'}
                </p>
              ) : (
                <TechnicalTable
                  className="border-0"
                  headers={[
                    { label: 'Qualified name', className: 'px-5 lg:px-8' },
                    { label: 'Status', className: 'px-3' },
                    { label: 'Span Δ', align: 'right', className: 'px-3' },
                    { label: 'CC', align: 'right', className: 'px-5 lg:px-8' },
                  ]}
                >
                  {fnComp.matched.map((item) => (
                    <tr key={`matched-${item.name}`} className="hover:bg-hover transition-colors">
                      <td className="px-5 py-2.5 text-ink lg:px-8">{item.name}</td>
                      <td className="px-3 py-2.5 font-sans text-ink-muted">Matched</td>
                      <td className="px-3 py-2.5 text-right text-ink-muted">
                        {formatSignedDelta(item.delta.line_span)}L
                      </td>
                      <td className="px-5 py-2.5 text-right lg:px-8">
                        <span className="text-ink-dim">
                          {item.before.cyclomatic_complexity ?? '—'}→
                          {item.after.cyclomatic_complexity ?? '—'}
                        </span>{' '}
                        <span
                          className={
                            item.delta.cyclomatic_complexity < 0
                              ? 'text-ok font-medium'
                              : item.delta.cyclomatic_complexity > 0
                                ? 'text-err font-medium'
                                : 'text-ink-dim'
                          }
                        >
                          ({formatSignedDelta(item.delta.cyclomatic_complexity)})
                        </span>
                      </td>
                    </tr>
                  ))}
                  {fnComp.added.map((fn) => (
                    <tr key={`added-${fn.name}-${fn.start_line}`} className="hover:bg-hover transition-colors">
                      <td className="px-5 py-2.5 text-ink lg:px-8">{fn.name}</td>
                      <td className="px-3 py-2.5 font-sans text-ok">Added</td>
                      <td className="px-3 py-2.5 text-right text-ink-dim">
                        +{fn.end_line - fn.start_line + 1}L
                      </td>
                      <td className="px-5 py-2.5 text-right text-ink-muted lg:px-8">
                        {fn.cyclomatic_complexity ?? '—'}
                      </td>
                    </tr>
                  ))}
                  {fnComp.removed.map((fn) => (
                    <tr key={`removed-${fn.name}-${fn.start_line}`} className="hover:bg-hover transition-colors">
                      <td className="px-5 py-2.5 text-ink lg:px-8">{fn.name}</td>
                      <td className="px-3 py-2.5 font-sans text-err">Removed</td>
                      <td className="px-3 py-2.5 text-right text-ink-dim">
                        −{fn.end_line - fn.start_line + 1}L
                      </td>
                      <td className="px-5 py-2.5 text-right text-ink-dim lg:px-8">
                        {fn.cyclomatic_complexity ?? '—'}
                      </td>
                    </tr>
                  ))}
                  {fnComp.ambiguous.map((item) => (
                    <tr key={`ambig-${item.name}`} className="hover:bg-hover transition-colors">
                      <td className="px-5 py-2.5 text-ink lg:px-8">{item.name}</td>
                      <td className="px-3 py-2.5 font-sans text-warn">Ambiguous</td>
                      <td className="px-5 py-2.5 text-right font-sans text-ink-dim lg:px-8" colSpan={2}>
                        {item.before_count} before / {item.after_count} after
                      </td>
                    </tr>
                  ))}
                </TechnicalTable>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

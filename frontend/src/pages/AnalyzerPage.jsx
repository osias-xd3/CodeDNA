import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { analyzeCode } from '../api/client.js';
import CodeEditor from '../components/CodeEditor.jsx';
import HealthGauge from '../components/HealthGauge.jsx';
import NoticeBanner from '../components/NoticeBanner.jsx';
import SeverityBadge from '../components/SeverityBadge.jsx';
import StatCard from '../components/StatCard.jsx';
import { STATIC_EXAMPLES } from '../data/examples.js';
import { formatMetric, maxComplexity, readPythonFile } from '../utils/format.js';

const DEFAULT_EXAMPLE = STATIC_EXAMPLES[0];

export default function AnalyzerPage({ onOpenModelLab }) {
  const [code, setCode] = useState(DEFAULT_EXAMPLE.code);
  const [filename, setFilename] = useState(DEFAULT_EXAMPLE.filename);
  const [activeExampleId, setActiveExampleId] = useState(DEFAULT_EXAMPLE.id);
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [resultsTab, setResultsTab] = useState('findings');
  const [highlightedLine, setHighlightedLine] = useState(null);
  const fileInputRef = useRef(null);

  const isStale = result !== null && lastSubmitted !== code;

  const handleAnalyze = async (sourceOverride, filenameOverride) => {
    const targetCode = sourceOverride !== undefined ? sourceOverride : code;
    const targetFilename = filenameOverride !== undefined ? filenameOverride : filename;
    setError(null);
    setHighlightedLine(null);

    if (!targetCode.trim()) {
      setError('Enter Python source code or upload a .py file before analyzing.');
      return;
    }

    setLoading(true);
    try {
      const data = await analyzeCode({ code: targetCode, filename: targetFilename || null });
      setResult(data);
      setLastSubmitted(targetCode);
      setSeverityFilter('all');
    } catch (err) {
      setError(err.message || 'Analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadExample = (example) => {
    setCode(example.code);
    setFilename(example.filename);
    setActiveExampleId(example.id);
    setError(null);
    setHighlightedLine(null);
    setResult(null);
    setLastSubmitted(null);
  };

  const handleReset = () => {
    const current = STATIC_EXAMPLES.find((e) => e.id === activeExampleId) || DEFAULT_EXAMPLE;
    handleLoadExample(current);
  };

  const handleClear = () => {
    setCode('');
    setFilename(null);
    setError(null);
    setResult(null);
    setLastSubmitted(null);
    setHighlightedLine(null);
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const loaded = await readPythonFile(file);
      setCode(loaded.code);
      setFilename(loaded.filename);
      setActiveExampleId(null);
      setResult(null);
      setLastSubmitted(null);
      setHighlightedLine(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredFindings = useMemo(() => {
    if (!result?.findings) return [];
    if (severityFilter === 'all') return result.findings;
    return result.findings.filter((f) => f.severity === severityFilter);
  }, [result, severityFilter]);

  const maxCc = useMemo(() => maxComplexity(result?.functions), [result]);
  const modelStatus = result?.model_status;
  const liveUnavailable = result ? !result.live_predictions_available : true;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-ink-dim mr-1">
            Examples
          </span>
          {STATIC_EXAMPLES.map((example) => {
            const active = activeExampleId === example.id && code === example.code;
            return (
              <button
                key={example.id}
                type="button"
                onClick={() => handleLoadExample(example)}
                title={example.summary}
                className={`rounded-md border px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                  active
                    ? 'border-accent/60 bg-accent-dim text-accent'
                    : 'border-border bg-surface-inset text-ink-muted hover:border-border-strong hover:text-ink'
                }`}
              >
                {example.label}
              </button>
            );
          })}

          <div className="hidden sm:block h-5 w-px bg-border mx-1" aria-hidden="true" />

          <input
            ref={fileInputRef}
            type="file"
            accept=".py,.py.txt,text/x-python"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Upload Python file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-raised px-2.5 py-1.5 text-xs font-medium text-ink hover:border-accent/60 hover:text-accent transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload .py
          </button>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={() => handleAnalyze()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-canvas hover:brightness-110 active:translate-y-px disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Analyzing…
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Analyze Code
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <NoticeBanner variant="critical" title="Request error">
          {error}
        </NoticeBanner>
      )}

      {/* Main split workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left: Source editor */}
        <section className="lg:col-span-6 space-y-3" aria-label="Python source input">
          <CodeEditor
            id="analyzer-code-input"
            label="Source Input"
            value={code}
            onChange={(next) => setCode(next)}
            onSubmitShortcut={() => handleAnalyze()}
            findings={isStale ? [] : result?.findings || []}
            highlightedLine={highlightedLine}
            filename={filename}
            heightClass="h-[460px] lg:h-[580px]"
          />

          <p className="text-[11px] text-ink-dim leading-relaxed">
            Source code is analyzed purely as text via AST, Radon, and isolated Ruff. Submitted
            Python is never executed or imported.
          </p>
        </section>

        {/* Right: Results */}
        <section className="lg:col-span-6 space-y-4" aria-label="Analysis results">
          {isStale && (
            <NoticeBanner variant="warning" title="Source modified since last run">
              Results below reflect the previous snapshot. Click Analyze Code to refresh.
            </NoticeBanner>
          )}

          {!result && !loading && (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-surface/60 p-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface-raised text-accent">
                <Play className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-sm font-semibold text-ink">Ready to analyze</h2>
              <p className="mt-1.5 max-w-sm text-xs text-ink-muted leading-relaxed">
                Paste Python code, upload a <span className="font-mono">.py</span> file, or select
                an example above, then click <strong className="text-ink">Analyze Code</strong> to
                run static checks and view findings.
              </p>
              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={!code.trim()}
                className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-canvas hover:brightness-110 disabled:opacity-50 transition cursor-pointer"
              >
                Run analysis on current code
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {loading && !result && (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-lg border border-border bg-surface p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
              <p className="mt-3 text-xs text-ink-muted">Running AST, Radon, and Ruff checks…</p>
            </div>
          )}

          {result && (
            <>
              {/* Syntax error or partial failure banner */}
              {result.status === 'invalid' && (
                <NoticeBanner variant="critical" title="Invalid Python syntax — score unavailable">
                  {result.findings?.[0] ? (
                    <span className="font-mono">
                      Line {result.findings[0].start_line}, Col {result.findings[0].start_column}:{' '}
                      {result.findings[0].description}
                    </span>
                  ) : (
                    'Python could not parse this module.'
                  )}
                </NoticeBanner>
              )}

              {result.status === 'partial' && (
                <NoticeBanner variant="warning" title="Partial analysis — score unavailable">
                  One or more tools failed:{' '}
                  <span className="font-mono">
                    {Object.entries(result.tool_errors || {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </span>
                </NoticeBanner>
              )}

              {/* Static vs ML distinction card */}
              <div className="rounded-lg border border-border bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="h-4 w-4 text-warning" aria-hidden="true" />
                    <span className="text-xs font-semibold text-ink">
                      ML Long Method Classification
                    </span>
                    <span className="rounded border border-warning/40 bg-warning-dim px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-warning">
                      {liveUnavailable ? 'Live Unavailable' : 'Live Ready'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenModelLab}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    Open Model Lab
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-ink-muted leading-relaxed">
                  {liveUnavailable
                    ? 'Offline ML evaluation is available in Model Lab, but live Long Method classification is not currently validated for submitted source code. No ML predictions or confidence scores are shown here.'
                    : modelStatus?.reason}
                </p>
                {modelStatus && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-dim">
                    <span>status: {modelStatus.status}</span>
                    <span>live_validated: {String(Boolean(modelStatus.live_validated))}</span>
                    <span>
                      live_predictions_available: {String(Boolean(result.live_predictions_available))}
                    </span>
                  </div>
                )}
              </div>

              {/* Health Gauge */}
              <HealthGauge
                score={result.health_score}
                severityCounts={result.severity_counts}
                scoreVersion={result.score_version}
                status={result.status}
              />

              {/* Metrics grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <StatCard label="Lines of Code" value={result.lines_of_code ?? '—'} sublabel="Physical lines" />
                <StatCard
                  label="Functions"
                  value={result.function_count ?? '—'}
                  sublabel="Includes nested & async"
                />
                <StatCard label="Classes" value={result.class_count ?? '—'} />
                <StatCard
                  label="Max Complexity"
                  value={maxCc ?? '—'}
                  valueTone={maxCc !== null && maxCc > 10 ? 'negative' : 'default'}
                  sublabel={maxCc !== null && maxCc > 10 ? 'Exceeds CC > 10' : 'Radon cyclomatic'}
                />
                <StatCard
                  label="Maintainability"
                  value={
                    result.maintainability_index !== null &&
                    result.maintainability_index !== undefined
                      ? formatMetric(result.maintainability_index, 2)
                      : '—'
                  }
                  sublabel="Radon MI (informational)"
                />
                <StatCard
                  label="Static Findings"
                  value={result.findings ? result.findings.length : 0}
                  sublabel={result.status === 'ok' ? 'Complete scan' : result.status}
                />
              </div>

              {/* Functions breakdown */}
              {Array.isArray(result.functions) && result.functions.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-border bg-surface">
                  <div className="border-b border-border px-4 py-2.5 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Functions ({result.functions.length})
                    </h3>
                    <span className="font-mono text-[11px] text-ink-dim">Click row to jump</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-surface-inset text-[11px] uppercase tracking-wider text-ink-dim">
                        <tr>
                          <th className="px-4 py-2 font-medium">Qualified Name</th>
                          <th className="px-3 py-2 font-medium">Lines</th>
                          <th className="px-4 py-2 font-medium text-right">Complexity (CC)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono">
                        {result.functions.map((fn) => {
                          const highCc =
                            typeof fn.cyclomatic_complexity === 'number' &&
                            fn.cyclomatic_complexity > 10;
                          return (
                            <tr
                              key={`${fn.name}-${fn.start_line}`}
                              onClick={() => setHighlightedLine(fn.start_line)}
                              className="cursor-pointer hover:bg-surface-raised transition-colors"
                            >
                              <td className="px-4 py-2 text-ink">{fn.name}</td>
                              <td className="px-3 py-2 text-ink-muted tabular-nums">
                                {fn.start_line}–{fn.end_line}
                              </td>
                              <td className="px-4 py-2 text-right tabular-nums">
                                <span
                                  className={
                                    highCc
                                      ? 'rounded border border-critical/40 bg-critical-dim px-1.5 py-0.5 text-critical font-semibold'
                                      : 'text-ink'
                                  }
                                >
                                  {fn.cyclomatic_complexity ?? '—'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Findings & Recommendations panel */}
              <div className="overflow-hidden rounded-lg border border-border bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                  <div className="flex items-center gap-1" role="tablist" aria-label="Findings view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={resultsTab === 'findings'}
                      onClick={() => setResultsTab('findings')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        resultsTab === 'findings'
                          ? 'bg-surface-raised text-ink border border-border-strong'
                          : 'text-ink-muted hover:text-ink border border-transparent'
                      }`}
                    >
                      Findings ({result.findings?.length || 0})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={resultsTab === 'recommendations'}
                      onClick={() => setResultsTab('recommendations')}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        resultsTab === 'recommendations'
                          ? 'bg-surface-raised text-ink border border-border-strong'
                          : 'text-ink-muted hover:text-ink border border-transparent'
                      }`}
                    >
                      Recommendations ({result.recommendations?.length || 0})
                    </button>
                  </div>

                  {resultsTab === 'findings' && (
                    <div className="flex items-center gap-1" role="group" aria-label="Filter by severity">
                      {['all', 'high', 'medium', 'low'].map((level) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setSeverityFilter(level)}
                          className={`rounded px-2 py-0.5 font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                            severityFilter === level
                              ? 'bg-accent-dim text-accent border border-accent/40'
                              : 'text-ink-dim hover:text-ink border border-transparent'
                          }`}
                        >
                          {level}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {resultsTab === 'findings' ? (
                  filteredFindings.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 p-6 text-xs text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      {result.findings?.length === 0
                        ? 'No static findings reported for this module.'
                        : `No ${severityFilter}-severity findings match the active filter.`}
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {filteredFindings.map((finding, idx) => (
                        <li
                          key={`${finding.rule_id}-${finding.start_line}-${finding.start_column}-${idx}`}
                          onClick={() => setHighlightedLine(finding.start_line)}
                          className="cursor-pointer p-4 hover:bg-surface-raised/70 transition-colors space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <SeverityBadge severity={finding.severity} />
                              <span className="font-mono text-xs font-semibold text-ink">
                                {finding.rule_id}
                              </span>
                              <span className="rounded bg-surface-inset px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-ink-dim border border-border">
                                {finding.source} · {finding.category}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-accent tabular-nums">
                              L{finding.start_line}:{finding.start_column}
                              {finding.end_line !== finding.start_line
                                ? `–L${finding.end_line}`
                                : ''}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-ink">{finding.description}</p>
                          <p className="text-xs text-ink-muted leading-relaxed">
                            {finding.explanation}
                          </p>
                          <p className="text-xs text-success/90 leading-relaxed">
                            <span className="font-semibold">Suggestion:</span>{' '}
                            {finding.recommended_improvement}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )
                ) : (result.recommendations?.length || 0) === 0 ? (
                  <div className="flex items-center justify-center gap-2 p-6 text-xs text-ink-muted">
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                    No rule-based refactoring suggestions for this module.
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {result.recommendations.map((rec) => (
                      <li key={rec.rule_id} className="p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <SeverityBadge severity={rec.severity} />
                            <span className="font-mono text-xs font-semibold text-ink">
                              {rec.rule_id}
                            </span>
                            <span className="text-[11px] text-ink-dim">
                              {rec.count} {rec.count === 1 ? 'occurrence' : 'occurrences'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                            {rec.lines.map((line) => (
                              <button
                                key={line}
                                type="button"
                                onClick={() => setHighlightedLine(line)}
                                className="rounded border border-border bg-surface-inset px-1.5 py-0.5 text-accent hover:border-accent/60 cursor-pointer"
                              >
                                L{line}
                              </button>
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-ink-muted">{rec.explanation}</p>
                        <p className="text-xs text-success/90">
                          <span className="font-semibold">Action:</span>{' '}
                          {rec.recommended_improvement}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, RotateCcw, Trash2, Upload } from 'lucide-react';
import { analyzeCode, fetchModels } from '../api/client.js';
import AnimatedButton from '../components/AnimatedButton.jsx';
import CodeEditor from '../components/CodeEditor.jsx';
import MetricDisplay from '../components/MetricDisplay.jsx';
import NoticeBanner from '../components/NoticeBanner.jsx';
import ScoreBar from '../components/ScoreBar.jsx';
import SeverityBadge from '../components/SeverityBadge.jsx';
import TechnicalTable from '../components/TechnicalTable.jsx';
import { STATIC_EXAMPLES } from '../data/examples.js';
import { animateChildren } from '../motion/anime.js';
import { formatMetric, maxComplexity, readPythonFile } from '../utils/format.js';

const DEFAULT_EXAMPLE = STATIC_EXAMPLES[0];
const DEFAULT_THRESHOLD = 0.5;
const FALLBACK_MODELS = [
  { id: 'decision_tree', display_name: 'Decision Tree', is_default: true, available: true },
  { id: 'logistic_regression', display_name: 'Logistic Regression', is_default: false, available: false },
  { id: 'random_forest', display_name: 'Random Forest', is_default: false, available: false },
  { id: 'knn', display_name: 'K-Nearest Neighbors', is_default: false, available: false },
  { id: 'svm', display_name: 'Support Vector Machine', is_default: false, available: false },
];

export default function AnalyzerPage({ onOpenModelLab }) {
  const [code, setCode] = useState(DEFAULT_EXAMPLE.code);
  const [filename, setFilename] = useState(DEFAULT_EXAMPLE.filename);
  const [activeExampleId, setActiveExampleId] = useState(DEFAULT_EXAMPLE.id);
  const [selectedModel, setSelectedModel] = useState('decision_tree');
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [modelsMeta, setModelsMeta] = useState(null);
  const [lastSubmitted, setLastSubmitted] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [inspectorTab, setInspectorTab] = useState('findings');
  const [highlightedLine, setHighlightedLine] = useState(null);
  const fileInputRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchModels(controller.signal)
      .then((payload) => {
        setModelsMeta(payload);
        if (payload?.default_model) setSelectedModel(payload.default_model);
      })
      .catch(() => {
        // Keep fallback options silently if API is temporarily offline.
      });
    return () => controller.abort();
  }, []);

  const modelOptions = modelsMeta?.models?.length ? modelsMeta.models : FALLBACK_MODELS;
  const activeModelMeta = modelOptions.find((m) => m.id === selectedModel) || null;

  const isStale = result !== null && lastSubmitted !== code;

  useEffect(() => {
    if (!result) return undefined;
    return animateChildren(resultsRef.current, '[data-reveal-item]', {
      distance: 8,
      duration: 380,
      staggerMs: 45,
    });
  }, [result]);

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
      const data = await analyzeCode({
        code: targetCode,
        filename: targetFilename || null,
        model_id: selectedModel,
        threshold,
      });
      setResult(data);
      setLastSubmitted(targetCode);
      setSeverityFilter('all');
      if (data.status === 'invalid') setInspectorTab('findings');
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
  const liveUnavailable = result ? !result.live_predictions_available : true;

  const metricItems = useMemo(() => {
    if (!result) return [];
    return [
      { label: 'LOC', value: result.lines_of_code ?? '—', hint: 'Physical lines' },
      { label: 'Functions', value: result.function_count ?? '—', hint: 'Includes nested and async' },
      { label: 'Classes', value: result.class_count ?? '—' },
      {
        label: 'Max CC',
        value: maxCc ?? '—',
        tone: maxCc !== null && maxCc > 10 ? 'err' : 'default',
        hint: 'Radon cyclomatic complexity (flag > 10)',
      },
      {
        label: 'MI',
        value:
          result.maintainability_index !== null && result.maintainability_index !== undefined
            ? formatMetric(result.maintainability_index, 1)
            : '—',
        hint: 'Radon Maintainability Index (informational)',
      },
      { label: 'Findings', value: result.findings ? result.findings.length : 0 },
    ];
  }, [result, maxCc]);

  const uploadControl = (
    <>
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
        className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
      >
        <Upload className="h-3 w-3" aria-hidden="true" />
        Upload .py
      </button>
    </>
  );

  return (
    <div className="flex flex-1 flex-col">
      {/* Compact monochrome toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-5 py-2 lg:px-8">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="mr-1.5 text-[11.5px] text-ink-dim">Samples</span>
          {STATIC_EXAMPLES.map((example) => {
            const active = activeExampleId === example.id && code === example.code;
            return (
              <button
                key={example.id}
                type="button"
                onClick={() => handleLoadExample(example)}
                title={example.summary}
                className={`rounded-[2px] px-2.5 py-1 font-mono text-[11.5px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-elevated text-ink ring-1 ring-inset ring-border-strong'
                    : 'text-ink-dim hover:bg-hover hover:text-ink-muted'
                }`}
              >
                {example.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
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
          <AnimatedButton size="sm" onClick={() => handleAnalyze()} disabled={loading}>
            {loading ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Analyzing…
              </span>
            ) : (
              'Analyze'
            )}
          </AnimatedButton>
        </div>
      </div>

      {error && (
        <NoticeBanner variant="critical" title="Request error" className="border-b border-border">
          {error}
        </NoticeBanner>
      )}

      {/* Editor-dominant split workspace */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:divide-x divide-border">
        <section
          aria-label="Python source input"
          className="flex flex-col border-b border-border lg:border-b-0"
        >
          <CodeEditor
            id="analyzer-code-input"
            label="Source"
            value={code}
            onChange={(next) => setCode(next)}
            onSubmitShortcut={() => handleAnalyze()}
            findings={isStale ? [] : result?.findings || []}
            highlightedLine={highlightedLine}
            filename={filename}
            headerActions={uploadControl}
            heightClass="h-[420px] lg:h-[calc(100vh-202px)] lg:min-h-[500px]"
          />
        </section>

        <section
          ref={resultsRef}
          aria-label="Analysis results"
          className="flex flex-col bg-surface/50 lg:h-[calc(100vh-132px)] lg:min-h-[570px] lg:overflow-y-auto"
        >
          {isStale && (
            <NoticeBanner variant="warning" title="Source modified" className="border-b border-border">
              Showing previous snapshot. Run Analyze to update.
            </NoticeBanner>
          )}

          {!result && !loading && (
            <div className="flex flex-1 flex-col items-start justify-center px-8 py-16">
              <p className="text-[14px] font-medium text-ink">Ready for inspection</p>
              <p className="mt-1.5 max-w-sm text-[13px] text-ink-muted leading-relaxed">
                Paste Python code, upload a <span className="font-mono text-ink">.py</span> file, or
                choose a sample, then press <span className="font-mono text-[12px] text-ink">Ctrl/⌘ + Enter</span>{' '}
                or click <span className="text-ink font-medium">Analyze</span>.
              </p>
              <p className="mt-4 text-[12px] text-ink-dim">
                Text-only analysis via AST, Radon, and isolated Ruff. Submitted code is never run.
              </p>
            </div>
          )}

          {loading && !result && (
            <div className="flex flex-1 items-center justify-center gap-2.5 px-8 py-16 text-[13px] text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin text-ink" aria-hidden="true" />
              <span>Running AST, Radon, and Ruff checks…</span>
            </div>
          )}

          {result && (
            <>
              {result.status === 'invalid' && (
                <NoticeBanner
                  variant="critical"
                  title="Syntax error"
                  className="border-b border-border"
                >
                  {result.findings?.[0] ? (
                    <span className="font-mono text-[12px]">
                      L{result.findings[0].start_line}:{result.findings[0].start_column}{' '}
                      {result.findings[0].description}
                    </span>
                  ) : (
                    'Python could not compile this module.'
                  )}
                </NoticeBanner>
              )}

              {result.status === 'partial' && (
                <NoticeBanner
                  variant="warning"
                  title="Partial analysis"
                  className="border-b border-border"
                >
                  Score withheld:{' '}
                  <span className="font-mono text-[12px]">
                    {Object.entries(result.tool_errors || {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ')}
                  </span>
                </NoticeBanner>
              )}

              <div className={`flex flex-1 flex-col transition-opacity duration-200 ${isStale ? 'opacity-65' : 'opacity-100'}`}>
                <div data-reveal-item>
                  <ScoreBar
                    score={result.health_score}
                    severityCounts={result.severity_counts}
                    scoreVersion={result.score_version}
                    status={result.status}
                  />
                </div>

              <div data-reveal-item>
                <MetricDisplay items={metricItems} />
              </div>

              <div
                data-reveal-item
                className="flex flex-col gap-2.5 border-b border-border bg-bg/60 px-5 py-3 text-[12px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-ink-muted">
                    <span
                      className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-warn align-middle"
                      aria-hidden="true"
                    />
                    {liveUnavailable
                      ? 'Live ML unvalidated — static analysis only (try selected model on dataset rows in Model Lab)'
                      : result.model_status?.reason}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenModelLab}
                    className="inline-flex items-center gap-1 font-medium text-ink hover:underline cursor-pointer shrink-0"
                  >
                    Model Lab
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-2">
                  <label className="flex items-center gap-2 text-[11px] text-ink-dim">
                    <span>ML Model</span>
                    <select
                      aria-label="Select ML model"
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      className="rounded-[2px] border border-border-strong bg-surface px-2 py-1 font-mono text-[11.5px] text-ink"
                    >
                      {modelOptions.map((m) => (
                        <option key={m.id} value={m.id} disabled={!m.available}>
                          {m.display_name}
                          {m.is_default ? ' — Default' : ''}
                          {!m.available ? ' (unavailable)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 text-[11px] text-ink-dim">
                    <span>Threshold</span>
                    <input
                      aria-label="Classification threshold"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={threshold}
                      onChange={(e) => setThreshold(Number(e.target.value))}
                      className="w-24 accent-[#F5F5F5] cursor-pointer"
                    />
                    <span className="font-mono text-[11.5px] tabular-nums text-ink">
                      {threshold.toFixed(2)}
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setThreshold(DEFAULT_THRESHOLD)}
                    disabled={Math.abs(threshold - DEFAULT_THRESHOLD) < 1e-9}
                    className="text-[11px] text-ink-dim hover:text-ink disabled:opacity-40 cursor-pointer"
                  >
                    Reset
                  </button>

                  {result.ml_config && (
                    <span className="ml-auto font-mono text-[10.5px] text-ink-dim">
                      Sent: {result.ml_config.display_name} @{' '}
                      {Number(result.ml_config.threshold).toFixed(2)} ·{' '}
                      {activeModelMeta?.available === false ? 'unavailable' : 'offline only'}
                    </span>
                  )}
                </div>
              </div>

              {/* Inspector tabs */}
              <div
                data-reveal-item
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4"
              >
                <div className="flex items-stretch gap-1" role="tablist" aria-label="Inspector sections">
                  {[
                    { id: 'findings', label: 'Findings', count: result.findings?.length || 0 },
                    {
                      id: 'recommendations',
                      label: 'Recommendations',
                      count: result.recommendations?.length || 0,
                    },
                    { id: 'functions', label: 'Functions', count: result.functions?.length || 0 },
                  ].map((tab) => {
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setInspectorTab(tab.id)}
                        className={`relative px-2.5 py-2.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                          active ? 'text-ink' : 'text-ink-dim hover:text-ink-muted'
                        }`}
                      >
                        {tab.label}
                        <span className="ml-1.5 font-mono text-[11px] tabular-nums text-ink-dim">
                          {tab.count}
                        </span>
                        {active && (
                          <span className="absolute inset-x-0 bottom-0 h-px bg-ink" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {inspectorTab === 'findings' && (
                  <div className="flex items-center gap-0.5 py-1.5" role="group" aria-label="Filter by severity">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'high', label: 'High' },
                      { id: 'medium', label: 'Med' },
                      { id: 'low', label: 'Low' },
                    ].map((level) => (
                      <button
                        key={level.id}
                        type="button"
                        onClick={() => setSeverityFilter(level.id)}
                        className={`rounded-[2px] px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          severityFilter === level.id
                            ? 'bg-elevated text-ink ring-1 ring-inset ring-border-strong'
                            : 'text-ink-dim hover:text-ink-muted'
                        }`}
                      >
                        {level.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div data-reveal-item className="flex-1">
                {inspectorTab === 'findings' &&
                  (filteredFindings.length === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-8 text-[13px] text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
                      <span>
                        {result.findings?.length === 0
                          ? 'No static findings reported for this module.'
                          : `No ${severityFilter}-severity findings match the active filter.`}
                      </span>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {filteredFindings.map((finding, idx) => {
                        const isSelected = highlightedLine === finding.start_line;
                        return (
                          <li key={`${finding.rule_id}-${finding.start_line}-${finding.start_column}-${idx}`}>
                            <button
                              type="button"
                              onClick={() => setHighlightedLine(finding.start_line)}
                              className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer hover:bg-hover ${
                                isSelected ? 'bg-elevated' : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <SeverityBadge severity={finding.severity} compact />
                                  <span className="font-mono text-[12px] font-medium text-ink">
                                    {finding.rule_id}
                                  </span>
                                  <span className="text-[11.5px] text-ink-dim truncate">
                                    {finding.category}
                                  </span>
                                </div>
                                <span className="font-mono text-[11.5px] tabular-nums text-ink-muted shrink-0">
                                  L{finding.start_line}:{finding.start_column}
                                  {finding.end_line !== finding.start_line
                                    ? `–${finding.end_line}`
                                    : ''}
                                </span>
                              </div>
                              <p className="mt-1 text-[13px] text-ink">{finding.description}</p>
                              <p className="mt-1 text-[12px] text-ink-muted leading-relaxed">
                                {finding.explanation} {finding.recommended_improvement}
                              </p>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ))}

                {inspectorTab === 'recommendations' &&
                  ((result.recommendations?.length || 0) === 0 ? (
                    <div className="flex items-center gap-2 px-5 py-8 text-[13px] text-ink-muted">
                      <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
                      <span>No rule-based refactoring suggestions for this module.</span>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {result.recommendations.map((rec) => (
                        <li key={rec.rule_id} className="px-5 py-3.5 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <SeverityBadge severity={rec.severity} compact />
                              <span className="font-mono text-[12px] font-medium text-ink">
                                {rec.rule_id}
                              </span>
                              <span className="text-[11.5px] text-ink-dim">
                                {rec.count} {rec.count === 1 ? 'hit' : 'hits'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                              {rec.lines.map((line) => (
                                <button
                                  key={line}
                                  type="button"
                                  onClick={() => setHighlightedLine(line)}
                                  className="text-ink-muted hover:text-ink hover:underline cursor-pointer tabular-nums"
                                >
                                  L{line}
                                </button>
                              ))}
                            </div>
                          </div>
                          <p className="text-[12.5px] text-ink-muted leading-relaxed">
                            {rec.explanation}
                          </p>
                          <p className="text-[12.5px] text-ink leading-relaxed">
                            <span className="text-ink-dim mr-1">Action:</span>
                            {rec.recommended_improvement}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ))}

                {inspectorTab === 'functions' &&
                  ((result.functions?.length || 0) === 0 ? (
                    <p className="px-5 py-8 text-[13px] text-ink-muted">
                      No functions or methods detected in this module.
                    </p>
                  ) : (
                    <TechnicalTable
                      className="border-x-0 border-t-0"
                      headers={[
                        { label: 'Qualified name', className: 'px-5' },
                        { label: 'Span', className: 'px-3' },
                        { label: 'Complexity', align: 'right', className: 'px-5' },
                      ]}
                    >
                      {result.functions.map((fn) => {
                        const highCc =
                          typeof fn.cyclomatic_complexity === 'number' &&
                          fn.cyclomatic_complexity > 10;
                        return (
                          <tr key={`${fn.name}-${fn.start_line}`} className="hover:bg-hover transition-colors">
                            <td className="px-5 py-2.5">
                              <button
                                type="button"
                                onClick={() => setHighlightedLine(fn.start_line)}
                                className="text-left text-ink hover:underline cursor-pointer"
                              >
                                {fn.name}
                              </button>
                            </td>
                            <td className="px-3 py-2.5 text-ink-dim">
                              L{fn.start_line}–{fn.end_line}
                            </td>
                            <td
                              className={`px-5 py-2.5 text-right font-medium ${
                                highCc ? 'text-err' : 'text-ink-muted'
                              }`}
                            >
                              {fn.cyclomatic_complexity ?? '—'}
                              {highCc && <span className="ml-1.5 text-[11px]">(&gt;10)</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </TechnicalTable>
                  ))}
              </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

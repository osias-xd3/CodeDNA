import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { fetchEvaluation } from '../api/client.js';
import ConfusionMatrixHeatmap from '../components/ConfusionMatrixHeatmap.jsx';
import MetricDisplay from '../components/MetricDisplay.jsx';
import MetricsChart from '../components/MetricsChart.jsx';
import NoticeBanner from '../components/NoticeBanner.jsx';
import PredictionLab from '../components/PredictionLab.jsx';
import {
  classDistributionFromMatrix,
  formatMetric,
  sumConfusionMatrices,
} from '../utils/format.js';

const CANDIDATE_LABELS = {
  majority: 'Majority baseline',
  loc_50: 'LOC ≥ 50 baseline',
  logistic_regression: 'Logistic Regression',
  decision_tree: 'Decision Tree',
  random_forest: 'Random Forest',
  knn: 'K-Nearest Neighbors',
  svm: 'Support Vector Machine',
};

const BASELINE_KEYS = new Set(['majority', 'loc_50']);

const SECTION_LINKS = [
  { id: 'overview', label: 'Overview' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'matrix-split', label: 'Matrix & split' },
  { id: 'prediction-lab', label: 'Prediction Lab' },
  { id: 'provenance', label: 'Provenance' },
];

function labelFor(key) {
  return CANDIDATE_LABELS[key] || key;
}

export default function ModelLabPage({ isActive = true }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('test');
  const [matrixCandidate, setMatrixCandidate] = useState(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchEvaluation(signal);
      setData(payload);
      if (payload?.test) setViewMode('test');
      else if (payload?.cv) setViewMode('cv');
      setMatrixCandidate(payload?.selected_model || Object.keys(payload?.cv || {})[0] || null);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setError(err.message || 'Could not load evaluation data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const candidates = useMemo(() => {
    if (!data) return [];
    const source = viewMode === 'test' && data.test ? data.test : data.cv || {};
    return Object.keys(source);
  }, [data, viewMode]);

  const chartData = useMemo(() => {
    if (!data) return [];
    return candidates.map((key) => {
      const metrics = viewMode === 'test' && data.test ? data.test[key] : data.cv?.[key]?.mean;
      return {
        name: labelFor(key),
        key,
        F1: metrics ? Number(metrics.f1.toFixed(4)) : 0,
        MCC: metrics ? Number(metrics.mcc.toFixed(4)) : 0,
      };
    });
  }, [data, candidates, viewMode]);

  const baselineF1 = useMemo(() => {
    if (!data) return null;
    const m = viewMode === 'test' && data.test ? data.test.loc_50 : data.cv?.loc_50?.mean;
    return typeof m?.f1 === 'number' ? m.f1 : null;
  }, [data, viewMode]);

  const activeMatrix = useMemo(() => {
    if (!data || !matrixCandidate) return null;
    if (viewMode === 'test' && data.test?.[matrixCandidate]?.confusion_matrix) {
      return data.test[matrixCandidate].confusion_matrix;
    }
    if (viewMode === 'cv' && data.cv?.[matrixCandidate]?.folds) {
      return sumConfusionMatrices(data.cv[matrixCandidate].folds);
    }
    return null;
  }, [data, matrixCandidate, viewMode]);

  const classDistribution = useMemo(() => {
    if (!data) return [];
    const rows = [];
    const cvMaj = data.cv?.majority?.folds;
    if (cvMaj) {
      const dist = classDistributionFromMatrix(sumConfusionMatrices(cvMaj));
      if (dist) rows.push({ split: 'Train CV (5 folds)', ...dist });
    }
    const testMaj = data.test?.majority?.confusion_matrix;
    if (testMaj) {
      const dist = classDistributionFromMatrix(testMaj);
      if (dist) rows.push({ split: 'Held-out test', ...dist });
    }
    return rows;
  }, [data]);

  const bestTestCandidate = useMemo(() => {
    if (!data?.test) return null;
    let bestKey = null;
    let bestF1 = -1;
    for (const [k, v] of Object.entries(data.test)) {
      if (BASELINE_KEYS.has(k)) continue;
      if (typeof v?.f1 === 'number' && v.f1 > bestF1) {
        bestF1 = v.f1;
        bestKey = k;
      }
    }
    return bestKey ? { key: bestKey, f1: bestF1, mcc: data.test[bestKey].mcc } : null;
  }, [data]);

  const handleCopySha = async (sha) => {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard API may be unavailable outside secure context
    }
  };

  if (loading && !data) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2.5 p-12 text-[13px] text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin text-ink" aria-hidden="true" />
        Loading evaluation artifacts from ml/artifacts/…
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 lg:p-8">
        <NoticeBanner
          variant="critical"
          title="Could not load evaluation data"
          action={
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-elevated px-3 py-1.5 text-[12px] text-ink hover:bg-hover cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          }
        >
          {error}
        </NoticeBanner>
      </div>
    );
  }

  if (!data || (!data.available && Object.keys(data.cv || {}).length === 0)) {
    return (
      <div className="p-6 lg:p-8 space-y-4">
        <NoticeBanner
          variant="warning"
          title="Evaluation unavailable"
          action={
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-1.5 border border-border-strong bg-elevated px-3 py-1.5 text-[12px] text-ink hover:bg-hover cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          }
        >
          {data?.reason || 'No saved evaluation artifacts found in ml/artifacts/.'}
        </NoticeBanner>
        <p className="text-[12.5px] text-ink-dim">
          Metrics are never fabricated. Run{' '}
          <code className="font-mono text-ink">.venv-phase4/bin/python -m ml.train</code> to
          generate verified artifacts.
        </p>
      </div>
    );
  }

  const dataset = data.dataset || {};
  const offlineFeatures = data.feature_schema?.offline?.ordered_features || [];

  const summaryItems = [
    {
      label: 'Selected (CV)',
      value: data.selected_model ? labelFor(data.selected_model) : 'None',
      hint: data.selected_parameters
        ? Object.entries(data.selected_parameters)
            .map(([k, v]) => `${k.replace('model__', '')}=${v}`)
            .join(', ')
        : undefined,
    },
    {
      label: 'Unique rows',
      value: dataset.unique_records ?? '—',
      hint:
        dataset.removed_duplicates != null
          ? `${dataset.removed_duplicates} duplicate vectors collapsed`
          : undefined,
    },
    {
      label: 'Train / Holdout',
      value:
        dataset.train_size != null && dataset.test_size != null
          ? `${dataset.train_size} / ${dataset.test_size}`
          : '—',
    },
    { label: 'Offline features', value: offlineFeatures.length },
    {
      label: 'Live inference',
      value: data.live_validated ? 'Validated' : 'Disabled',
      tone: data.live_validated ? 'ok' : 'warn',
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col xl:flex-row">
      {/* Sticky research section nav */}
      <aside className="hidden xl:block w-52 shrink-0 border-r border-border bg-bg">
        <nav aria-label="Model Lab sections" className="sticky top-14 py-8 px-4 space-y-1">
          <p className="px-2.5 pb-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-dim">
            Contents
          </p>
          {SECTION_LINKS.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="block px-2.5 py-1.5 text-[12.5px] text-ink-muted hover:text-ink transition-colors"
            >
              {sec.label}
            </a>
          ))}
        </nav>
      </aside>

      <div className="flex-1 min-w-0 bg-bg">
        {/* Editorial Page Header */}
        <section id="overview" className="border-b border-border">
          <div className="flex flex-col gap-4 px-5 py-8 sm:flex-row sm:items-end sm:justify-between lg:px-10 lg:py-10">
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-dim">
                Offline empirical study · {data.status}
              </p>
              <h1 className="text-[clamp(1.9rem,3.4vw,2.75rem)] font-medium leading-[1.06] tracking-[-0.03em] text-ink">
                Model <span className="font-serif italic font-normal">Lab</span>
              </h1>
              <p className="text-[13px] text-ink-muted">
                Sandouka &amp; Aljamaan (2023) Long Method dataset ·{' '}
                <code className="font-mono text-[12px] text-ink">{data.artifacts_directory}/</code>{' '}
                · v{data.model_version || '—'} · seed {dataset.seed ?? '—'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="inline-flex border border-border bg-surface p-0.5 rounded-[2px]"
                role="group"
                aria-label="Metric evaluation split"
              >
                <button
                  type="button"
                  disabled={!data.test}
                  onClick={() => setViewMode('test')}
                  className={`rounded-[1px] px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    viewMode === 'test' ? 'bg-ink text-bg' : 'text-ink-dim hover:text-ink-muted'
                  }`}
                >
                  Held-out test
                </button>
                <button
                  type="button"
                  disabled={Object.keys(data.cv || {}).length === 0}
                  onClick={() => setViewMode('cv')}
                  className={`rounded-[1px] px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    viewMode === 'cv' ? 'bg-ink text-bg' : 'text-ink-dim hover:text-ink-muted'
                  }`}
                >
                  5-fold CV
                </button>
              </div>

              <button
                type="button"
                onClick={() => load()}
                className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-[12px] text-ink-muted hover:text-ink hover:border-border-strong transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          <MetricDisplay items={summaryItems} className="border-t border-border border-b-0" />
        </section>

        <div className="px-5 py-8 space-y-12 lg:px-10">
          {!data.live_predictions_available && (
            <NoticeBanner variant="warning" title="Offline evaluation only">
              {data.reason}
            </NoticeBanner>
          )}

          {/* Comparison */}
          <section id="comparison" className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
                  Model comparison —{' '}
                  <span className="font-serif italic font-normal">
                    {viewMode === 'test'
                      ? `held-out test (n = ${dataset.test_size ?? '—'})`
                      : '5-fold cross-validation'}
                  </span>
                </h2>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {viewMode === 'test'
                    ? data.holdout_reused
                      ? 'Reused stratified holdout split (Phase 5 baseline) for comparison only — never used for tuning.'
                      : 'Evaluated once on the untouched stratified holdout partition.'
                    : 'Ranked by mean positive-class F1 across five stratified training folds.'}
                </p>
              </div>

              {bestTestCandidate &&
                data.selected_model &&
                bestTestCandidate.key !== data.selected_model && (
                  <p className="text-[12px] text-ink-dim">
                    CV selected <span className="text-ink">{labelFor(data.selected_model)}</span>;{' '}
                    {labelFor(bestTestCandidate.key)} scored highest on holdout (F1{' '}
                    <span className="font-mono text-ink-muted">{formatMetric(bestTestCandidate.f1)}</span>).
                  </p>
                )}
            </div>

            <div className="border border-border bg-surface/60 px-4 py-5">
              <MetricsChart data={chartData} baselineF1={baselineF1} isActive={isActive} />
            </div>

            <div className="overflow-x-auto border border-border bg-bg">
              <table className="w-full text-left text-[12.5px]">
                <thead className="border-b border-border bg-surface text-[11px] uppercase tracking-[0.06em] text-ink-dim">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Algorithm</th>
                    <th className="px-3 py-2.5 font-medium text-right">Accuracy</th>
                    <th className="px-3 py-2.5 font-medium text-right">Precision</th>
                    <th className="px-3 py-2.5 font-medium text-right">Recall</th>
                    <th className="px-3 py-2.5 font-medium text-right">F1</th>
                    <th className="px-4 py-2.5 font-medium text-right">MCC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono tabular-nums">
                  {candidates.map((key) => {
                    const isSelected = data.selected_model === key;
                    const isBaseline = BASELINE_KEYS.has(key);
                    const m =
                      viewMode === 'test' && data.test ? data.test[key] : data.cv?.[key]?.mean;
                    const sd = viewMode === 'cv' ? data.cv?.[key]?.sd : null;
                    const isMatrixActive = matrixCandidate === key;
                    return (
                      <tr
                        key={key}
                        className={`transition-colors hover:bg-hover ${
                          isMatrixActive ? 'bg-elevated' : ''
                        } ${isSelected ? 'border-l-2 border-l-ink' : 'border-l-2 border-l-transparent'}`}
                      >
                        <td className="px-4 py-3 font-sans">
                          <button
                            type="button"
                            onClick={() => setMatrixCandidate(key)}
                            className="flex items-center gap-2 text-left cursor-pointer"
                          >
                            <span className="font-medium text-ink">{labelFor(key)}</span>
                            {isBaseline && (
                              <span className="font-mono text-[10.5px] text-ink-dim">baseline</span>
                            )}
                            {isSelected && (
                              <span className="font-mono text-[10.5px] text-ink">selected</span>
                            )}
                          </button>
                        </td>
                        {['accuracy', 'precision', 'recall', 'f1', 'mcc'].map((metricKey) => (
                          <td
                            key={metricKey}
                            className={`px-3 py-3 text-right ${metricKey === 'mcc' ? 'pr-4' : ''} ${
                              metricKey === 'f1' && isSelected ? 'text-ink font-semibold' : 'text-ink-muted'
                            }`}
                          >
                            {formatMetric(m?.[metricKey])}
                            {sd && (
                              <span className="block text-[10.5px] text-ink-dim">
                                ±{formatMetric(sd[metricKey])}
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Confusion Matrix & Class Split */}
          <section id="matrix-split" className="grid grid-cols-1 gap-10 border-t border-border pt-10 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[18px] font-medium tracking-[-0.02em] text-ink">
                    Confusion matrix
                  </h3>
                  <p className="text-[12px] text-ink-dim">
                    {viewMode === 'test' ? 'Held-out test split' : 'Summed across 5 validation folds'}
                  </p>
                </div>
                <label className="sr-only" htmlFor="matrix-candidate-select">
                  Select candidate for confusion matrix
                </label>
                <select
                  id="matrix-candidate-select"
                  value={matrixCandidate || ''}
                  onChange={(e) => setMatrixCandidate(e.target.value)}
                  className="rounded-[2px] border border-border-strong bg-surface px-2.5 py-1.5 text-[12px] text-ink"
                >
                  {candidates.map((k) => (
                    <option key={k} value={k}>
                      {labelFor(k)}
                    </option>
                  ))}
                </select>
              </div>
              <ConfusionMatrixHeatmap
                matrix={activeMatrix}
                positiveLabel={data.positive_label ?? 1}
              />
            </div>

            <div className="space-y-5">
              <div>
                <h3 className="text-[18px] font-medium tracking-[-0.02em] text-ink">
                  Class distribution
                </h3>
                <p className="text-[12px] text-ink-dim">
                  Derived directly from the deduplicated evaluation confusion matrices.
                </p>
              </div>

              {classDistribution.length > 0 ? (
                <div className="space-y-5 pt-1">
                  {classDistribution.map((row) => {
                    const negPct = (row.negative / row.total) * 100;
                    const posPct = (row.positive / row.total) * 100;
                    return (
                      <div key={row.split} className="space-y-2">
                        <div className="flex items-baseline justify-between text-[12.5px]">
                          <span className="font-medium text-ink">{row.split}</span>
                          <span className="font-mono text-[11.5px] text-ink-dim tabular-nums">
                            n = {row.total}
                          </span>
                        </div>
                        <div className="flex h-3 w-full overflow-hidden bg-elevated">
                          <div
                            className="h-full bg-ink"
                            style={{ width: `${negPct}%` }}
                            title={`Negative: ${row.negative} (${negPct.toFixed(1)}%)`}
                          />
                          <div
                            className="h-full bg-[#5A5A5A]"
                            style={{ width: `${posPct}%` }}
                            title={`Positive: ${row.positive} (${posPct.toFixed(1)}%)`}
                          />
                        </div>
                        <div className="flex items-center justify-between font-mono text-[11.5px] tabular-nums text-ink-muted">
                          <span>0 Clean · {row.negative} ({negPct.toFixed(1)}%)</span>
                          <span>1 Long · {row.positive} ({posPct.toFixed(1)}%)</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[12.5px] text-ink-dim">Class counts unavailable.</p>
              )}

              {Array.isArray(dataset.fold_sizes) && (
                <p className="border-t border-border pt-3 font-mono text-[11.5px] text-ink-dim tabular-nums">
                  Fold sizes: [{dataset.fold_sizes.join(', ')}] · stratified by class · no project
                  IDs
                </p>
              )}
            </div>
          </section>

          <PredictionLab
            offlineModelAvailable={Boolean(data.offline_model_available)}
            availableModels={data.models || []}
            defaultModelId={data.default_model || data.selected_model || 'decision_tree'}
          />

          {/* Provenance & Limitations */}
          <section id="provenance" className="border-t border-border pt-10 space-y-5">
            <h3 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
              Provenance &amp; <span className="font-serif italic font-normal">limitations</span>
            </h3>
            <dl className="divide-y divide-border border border-border bg-surface/40 text-[12.5px]">
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Dataset DOI</dt>
                <dd className="font-mono">
                  {dataset.doi ? (
                    <a
                      href={`https://doi.org/${dataset.doi}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-ink hover:underline"
                    >
                      {dataset.doi}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">SHA-256</dt>
                <dd className="flex items-center gap-2 font-mono text-[11.5px] text-ink-muted min-w-0">
                  <span className="truncate">{dataset.sha256 || '—'}</span>
                  {dataset.sha256 && (
                    <button
                      type="button"
                      onClick={() => handleCopySha(dataset.sha256)}
                      className="inline-flex items-center text-ink-dim hover:text-ink cursor-pointer shrink-0"
                      title="Copy SHA-256 digest"
                    >
                      {copiedHash ? (
                        <Check className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Target header</dt>
                <dd className="font-mono text-ink">
                  {dataset.target_column ? JSON.stringify(dataset.target_column) : '—'}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Split &amp; selection</dt>
                <dd className="text-ink-muted leading-relaxed">
                  {dataset.split_description} Selection: {dataset.selection_criterion}.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Published row count</dt>
                <dd className="text-ink-muted leading-relaxed">
                  Zenodo v1 and GitHub mirrors both contain <strong className="text-ink">894</strong>{' '}
                  raw rows (209 positive / 685 negative; 816 unique after collapsing{' '}
                  {dataset.removed_duplicates ?? '—'} duplicate vectors). The 2023 PeerJ text
                  describes 1,000 samples (200/800); the 106-row difference is undocumented, and the
                  authors&apos; 2025 IJSEKE paper likewise reports 894 Long Method samples.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Offline schema ({offlineFeatures.length})</dt>
                <dd className="font-mono text-[11.5px] text-ink-muted leading-relaxed">
                  {offlineFeatures.join(', ')}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Feature importance</dt>
                <dd className="text-ink-muted">
                  Not exported in the current saved <code className="font-mono text-[11.5px]">ml/artifacts/</code>{' '}
                  payload. No weights are fabricated in the UI.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                <dt className="text-ink-dim">Live schema status</dt>
                <dd className="text-ink-muted leading-relaxed">
                  <code className="font-mono text-[11.5px] text-warn mr-1.5">
                    {data.feature_schema?.live_status || 'blocked'}
                  </code>
                  {data.feature_schema?.live_reason}
                </dd>
              </div>
              {data.package_versions && (
                <div className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[200px_1fr]">
                  <dt className="text-ink-dim">Environment</dt>
                  <dd className="font-mono text-[11.5px] text-ink-muted">
                    Python {data.python_version || '—'} ·{' '}
                    {Object.entries(data.package_versions)
                      .map(([pkg, ver]) => `${pkg}==${ver}`)
                      .join(' · ')}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

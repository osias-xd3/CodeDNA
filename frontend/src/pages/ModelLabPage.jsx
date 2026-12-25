import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Database,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { fetchEvaluation } from '../api/client.js';
import NoticeBanner from '../components/NoticeBanner.jsx';
import PredictionLab from '../components/PredictionLab.jsx';
import StatCard from '../components/StatCard.jsx';
import {
  classDistributionFromMatrix,
  formatMetric,
  sumConfusionMatrices,
} from '../utils/format.js';

const CANDIDATE_LABELS = {
  majority: 'Majority Baseline',
  loc_50: 'LOC ≥ 50 Baseline',
  logistic_regression: 'Logistic Regression',
  decision_tree: 'Decision Tree',
  random_forest: 'Random Forest',
};

const BASELINE_KEYS = new Set(['majority', 'loc_50']);

function labelFor(key) {
  return CANDIDATE_LABELS[key] || key;
}

export default function ModelLabPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('test'); // 'test' | 'cv'
  const [matrixCandidate, setMatrixCandidate] = useState(null);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchEvaluation(signal);
      setData(payload);
      if (payload?.test) {
        setViewMode('test');
      } else if (payload?.cv) {
        setViewMode('cv');
      }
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
        Accuracy: metrics ? Number(metrics.accuracy.toFixed(4)) : 0,
        Precision: metrics ? Number(metrics.precision.toFixed(4)) : 0,
        Recall: metrics ? Number(metrics.recall.toFixed(4)) : 0,
        F1: metrics ? Number(metrics.f1.toFixed(4)) : 0,
        MCC: metrics ? Number(metrics.mcc.toFixed(4)) : 0,
      };
    });
  }, [data, candidates, viewMode]);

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
      const sum = sumConfusionMatrices(cvMaj);
      const dist = classDistributionFromMatrix(sum);
      if (dist) {
        rows.push({
          split: 'Train CV (5 folds)',
          Negative: dist.negative,
          Positive: dist.positive,
          total: dist.total,
        });
      }
    }
    const testMaj = data.test?.majority?.confusion_matrix;
    if (testMaj) {
      const dist = classDistributionFromMatrix(testMaj);
      if (dist) {
        rows.push({
          split: 'Held-out Test',
          Negative: dist.negative,
          Positive: dist.positive,
          total: dist.total,
        });
      }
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

  if (loading && !data) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-lg border border-border bg-surface p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent" aria-hidden="true" />
        <p className="mt-3 text-xs text-ink-muted">Loading evaluation artifacts from ml/artifacts/…</p>
      </div>
    );
  }

  if (error) {
    return (
      <NoticeBanner
        variant="critical"
        title="Could not load evaluation data"
        action={
          <button
            type="button"
            onClick={() => load()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:text-accent cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        }
      >
        {error}
      </NoticeBanner>
    );
  }

  if (!data || (!data.available && Object.keys(data.cv || {}).length === 0)) {
    return (
      <div className="space-y-4">
        <NoticeBanner
          variant="warning"
          title="Evaluation unavailable"
          action={
            <button
              type="button"
              onClick={() => load()}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:text-accent cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          }
        >
          {data?.reason || 'No saved evaluation artifacts were found in ml/artifacts/.'}
        </NoticeBanner>
        <div className="rounded-lg border border-dashed border-border-strong bg-surface/60 p-8 text-center text-xs text-ink-muted">
          Model metrics are never fabricated. Run{' '}
          <code className="rounded bg-surface-inset px-1.5 py-0.5 font-mono text-accent">
            .venv-phase4/bin/python -m ml.train
          </code>{' '}
          to generate verified artifacts.
        </div>
      </div>
    );
  }

  const dataset = data.dataset || {};
  const offlineFeatures = data.feature_schema?.offline?.ordered_features || [];

  return (
    <div className="space-y-5">
      {/* Header & scope separation */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-ink">Long Method Model Lab</h2>
            <span className="rounded border border-accent/40 bg-accent-dim px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-accent">
              {data.status}
            </span>
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${
                data.live_predictions_available
                  ? 'border-success/40 bg-success-dim text-success'
                  : 'border-warning/40 bg-warning-dim text-warning'
              }`}
            >
              {data.live_predictions_available ? 'Live Ready' : 'Offline Only'}
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            Authoritative artifact directory:{' '}
            <code className="font-mono text-ink">{data.artifacts_directory}/</code> · Model
            version: <code className="font-mono text-ink">{data.model_version || '—'}</code>
          </p>
        </div>

        <button
          type="button"
          onClick={() => load()}
          className="inline-flex items-center gap-1.5 self-start rounded-md border border-border bg-surface-inset px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink transition-colors cursor-pointer lg:self-center"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh Artifacts
        </button>
      </div>

      {/* Explicit separation of offline evaluation vs live inference */}
      {!data.live_predictions_available && (
        <NoticeBanner variant="warning" title="Offline evaluation only — live inference not validated">
          {data.reason}
        </NoticeBanner>
      )}

      {/* Selected model & dataset overview */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard
          label="Selected Model (CV)"
          value={data.selected_model ? labelFor(data.selected_model) : 'None'}
          sublabel={
            data.selected_parameters
              ? Object.entries(data.selected_parameters)
                  .map(([k, v]) => `${k.replace('model__', '')}=${v}`)
                  .join(', ')
              : 'Training unavailable'
          }
        />
        <StatCard
          label="Unique Records"
          value={dataset.unique_records ?? '—'}
          sublabel={
            dataset.removed_duplicates !== undefined && dataset.removed_duplicates !== null
              ? `${dataset.removed_duplicates} duplicates removed`
              : null
          }
        />
        <StatCard
          label="Train / Holdout"
          value={
            dataset.train_size !== null && dataset.test_size !== null
              ? `${dataset.train_size} / ${dataset.test_size}`
              : '—'
          }
          sublabel={
            Array.isArray(dataset.fold_sizes) ? `5 folds: [${dataset.fold_sizes.join(', ')}]` : null
          }
        />
        <StatCard
          label="Offline Features"
          value={offlineFeatures.length}
          sublabel="Published CSV schema"
        />
        <StatCard
          label="Live Schema Status"
          value={data.live_validated ? 'Validated' : 'Blocked'}
          sublabel={`seed=${dataset.seed ?? '—'} · id_cols=${dataset.identifiers_available ? 'yes' : 'no'}`}
        />
      </div>

      {/* CV vs Held-out note when RF > DT on test */}
      {bestTestCandidate &&
        data.selected_model &&
        bestTestCandidate.key !== data.selected_model && (
          <NoticeBanner variant="info" title="Pre-registered CV selection preserved">
            <strong className="text-ink">{labelFor(data.selected_model)}</strong> was selected using
            5-fold training CV mean F1 (then MCC) before looking at the holdout split. On the
            untouched test set (n={dataset.test_size}),{' '}
            <strong className="text-ink">{labelFor(bestTestCandidate.key)}</strong> achieved a
            higher F1 ({formatMetric(bestTestCandidate.f1)}) and MCC (
            {formatMetric(bestTestCandidate.mcc)}). Both sets of numbers are reported transparently
            below.
          </NoticeBanner>
        )}

      {/* Model Comparison Chart + Toggle */}
      <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Model Comparison —{' '}
              {viewMode === 'test'
                ? `Held-Out Test Set (n = ${dataset.test_size ?? '—'})`
                : '5-Fold Cross-Validation (Mean)'}
            </h3>
            <p className="text-xs text-ink-muted">
              {viewMode === 'test'
                ? 'Evaluated once on the untouched stratified holdout partition.'
                : 'Mean score across five stratified training validation folds.'}
            </p>
          </div>
          <div
            className="inline-flex rounded-md border border-border bg-surface-inset p-0.5 self-start"
            role="group"
            aria-label="Metric evaluation split"
          >
            <button
              type="button"
              disabled={!data.test}
              onClick={() => setViewMode('test')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                viewMode === 'test'
                  ? 'bg-accent text-canvas font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Held-Out Test
            </button>
            <button
              type="button"
              disabled={!data.cv}
              onClick={() => setViewMode('cv')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                viewMode === 'cv'
                  ? 'bg-accent text-canvas font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              5-Fold CV Mean
            </button>
          </div>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#263247" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={{ stroke: '#263247' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 1]}
                tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                axisLine={{ stroke: '#263247' }}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0E1422',
                  border: '1px solid #33435E',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#E6ECF5',
                }}
                formatter={(val) => Number(val).toFixed(4)}
              />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#94A3B8' }} />
              <Bar dataKey="Accuracy" fill="#64748B" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Precision" fill="#22D3EE" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Recall" fill="#FBBF24" radius={[3, 3, 0, 0]} />
              <Bar dataKey="F1" fill="#34D399" radius={[3, 3, 0, 0]} />
              <Bar dataKey="MCC" fill="#A78BFA" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Exact metrics table */}
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-inset text-[11px] uppercase tracking-wider text-ink-dim">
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
                    onClick={() => setMatrixCandidate(key)}
                    className={`cursor-pointer transition-colors hover:bg-surface-raised ${
                      isSelected ? 'bg-accent-dim/25' : ''
                    } ${isMatrixActive ? 'ring-1 ring-inset ring-accent/40' : ''}`}
                  >
                    <td className="px-4 py-2.5 font-sans">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">{labelFor(key)}</span>
                        {isBaseline && (
                          <span className="rounded border border-border bg-surface-inset px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-dim">
                            baseline
                          </span>
                        )}
                        {isSelected && (
                          <span className="rounded border border-accent/50 bg-accent-dim px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent">
                            selected
                          </span>
                        )}
                      </div>
                    </td>
                    {['accuracy', 'precision', 'recall', 'f1', 'mcc'].map((metricKey) => (
                      <td
                        key={metricKey}
                        className={`px-3 py-2.5 text-right ${
                          metricKey === 'mcc' ? 'pr-4' : ''
                        } ${metricKey === 'f1' && isSelected ? 'text-accent font-semibold' : 'text-ink'}`}
                      >
                        {formatMetric(m?.[metricKey])}
                        {sd && (
                          <span className="block text-[10px] text-ink-dim">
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

      {/* Confusion matrix + Class distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Confusion matrix */}
        <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Confusion Matrix</h3>
              <p className="text-xs text-ink-muted">
                {viewMode === 'test'
                  ? `Held-out test split · order [${(data.confusion_matrix_order || [0, 1]).join(', ')}]`
                  : 'Summed across 5 validation folds'}
              </p>
            </div>
            <label className="sr-only" htmlFor="matrix-candidate-select">
              Select model for confusion matrix
            </label>
            <select
              id="matrix-candidate-select"
              value={matrixCandidate || ''}
              onChange={(e) => setMatrixCandidate(e.target.value)}
              className="rounded-md border border-border bg-surface-inset px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {candidates.map((k) => (
                <option key={k} value={k}>
                  {labelFor(k)}
                </option>
              ))}
            </select>
          </div>

          {activeMatrix ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div />
                <div className="text-[11px] uppercase tracking-wider text-ink-dim pb-1">
                  Pred 0 (Clean)
                </div>
                <div className="text-[11px] uppercase tracking-wider text-ink-dim pb-1">
                  Pred 1 (Long)
                </div>

                <div className="flex items-center justify-end pr-2 text-[11px] uppercase tracking-wider text-ink-dim">
                  Actual 0
                </div>
                <div className="rounded-lg border border-success/35 bg-success-dim/60 p-4">
                  <span className="block text-[10px] uppercase text-success">TN</span>
                  <span className="text-2xl font-semibold text-ink tabular-nums">
                    {activeMatrix[0][0]}
                  </span>
                </div>
                <div className="rounded-lg border border-warning/35 bg-warning-dim/55 p-4">
                  <span className="block text-[10px] uppercase text-warning">FP</span>
                  <span className="text-2xl font-semibold text-ink tabular-nums">
                    {activeMatrix[0][1]}
                  </span>
                </div>

                <div className="flex items-center justify-end pr-2 text-[11px] uppercase tracking-wider text-ink-dim">
                  Actual 1
                </div>
                <div className="rounded-lg border border-critical/35 bg-critical-dim/55 p-4">
                  <span className="block text-[10px] uppercase text-critical">FN</span>
                  <span className="text-2xl font-semibold text-ink tabular-nums">
                    {activeMatrix[1][0]}
                  </span>
                </div>
                <div className="rounded-lg border border-accent/40 bg-accent-dim/70 p-4">
                  <span className="block text-[10px] uppercase text-accent">TP</span>
                  <span className="text-2xl font-semibold text-ink tabular-nums">
                    {activeMatrix[1][1]}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-ink-dim text-center font-mono tabular-nums">
                Total samples:{' '}
                {activeMatrix[0][0] +
                  activeMatrix[0][1] +
                  activeMatrix[1][0] +
                  activeMatrix[1][1]}{' '}
                · Positive label: {data.positive_label ?? 1}
              </p>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-ink-muted">
              Confusion matrix unavailable for the selected candidate and split.
            </p>
          )}
        </section>

        {/* Class Distribution */}
        <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Class Distribution</h3>
            <p className="text-xs text-ink-muted">
              Computed directly from the deduplicated evaluation confusion matrices.
            </p>
          </div>
          {classDistribution.length > 0 ? (
            <>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={classDistribution}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#263247" vertical={false} />
                    <XAxis
                      dataKey="split"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={{ stroke: '#263247' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: '#263247' }}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0E1422',
                        border: '1px solid #33435E',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#E6ECF5',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Negative" fill="#22D3EE" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Positive" fill="#FBBF24" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                {classDistribution.map((row) => (
                  <div
                    key={row.split}
                    className="rounded border border-border bg-surface-inset px-3 py-2"
                  >
                    <span className="block font-sans text-ink-dim">{row.split}</span>
                    <span className="text-ink">
                      0: {row.Negative} ({((row.Negative / row.total) * 100).toFixed(1)}%)
                    </span>
                    <span className="block text-warning">
                      1: {row.Positive} ({((row.Positive / row.total) * 100).toFixed(1)}%)
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-xs text-ink-muted">
              Class counts unavailable.
            </p>
          )}
        </section>
      </div>

      {/* Interactive ML Prediction Lab (offline tabular demo only) */}
      <PredictionLab offlineModelAvailable={Boolean(data.offline_model_available)} />

      {/* Dataset, Feature Schema, Feature Importance & Limitations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Dataset Provenance & Methodology */}
        <section className="rounded-lg border border-border bg-surface p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">Dataset &amp; Methodology</h3>
          </div>
          <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
            <div className="rounded border border-border bg-surface-inset p-2.5">
              <dt className="text-[10px] uppercase tracking-wider text-ink-dim">DOI</dt>
              <dd className="mt-0.5 font-mono text-ink flex items-center gap-1">
                {dataset.doi ? (
                  <a
                    href={`https://doi.org/${dataset.doi}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline inline-flex items-center gap-1 truncate"
                  >
                    {dataset.doi}
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-inset p-2.5">
              <dt className="text-[10px] uppercase tracking-wider text-ink-dim">Target Column</dt>
              <dd className="mt-0.5 font-mono text-ink">
                {dataset.target_column ? JSON.stringify(dataset.target_column) : '—'}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-inset p-2.5 sm:col-span-2">
              <dt className="text-[10px] uppercase tracking-wider text-ink-dim">SHA-256</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-ink-muted break-all">
                {dataset.sha256 || '—'}
              </dd>
            </div>
            <div className="rounded border border-border bg-surface-inset p-2.5 sm:col-span-2">
              <dt className="text-[10px] uppercase tracking-wider text-ink-dim">Split &amp; Selection</dt>
              <dd className="mt-0.5 text-ink-muted leading-relaxed">
                {dataset.split_description} Selection: {dataset.selection_criterion}.
              </dd>
            </div>
          </dl>

          {data.package_versions && (
            <div className="pt-1">
              <p className="text-[10px] uppercase tracking-wider text-ink-dim mb-1.5">
                Training Environment (Python {data.python_version || '—'})
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                {Object.entries(data.package_versions).map(([pkg, ver]) => (
                  <span
                    key={pkg}
                    className="rounded border border-border bg-surface-inset px-2 py-0.5 text-ink-muted"
                  >
                    {pkg}=={ver}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Feature Schema, Feature Importance & Limitations */}
        <section className="rounded-lg border border-border bg-surface p-4 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Feature Schema &amp; Importance
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              Offline schema ({offlineFeatures.length} published measurements):
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[11px]">
              {offlineFeatures.map((feat) => (
                <span
                  key={feat}
                  className="rounded border border-border bg-surface-inset px-2 py-0.5 text-ink"
                >
                  {feat}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded border border-border bg-surface-inset p-3 text-xs">
            <p className="font-semibold text-ink flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              Feature Importance
            </p>
            <p className="mt-1 text-ink-muted leading-relaxed">
              Not exported in the current saved <code className="font-mono">ml/artifacts/</code>{' '}
              evaluation payload. No importance weights are fabricated or estimated in the UI.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <ShieldAlert className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
              Known Dataset Limitations
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs text-ink-muted leading-relaxed">
              <li>
                No project, file, or line-span identifiers exist in the CSV, so project-held-out
                validation is impossible.
              </li>
              <li>
                {dataset.removed_duplicates ?? '—'} duplicate metric vectors were collapsed prior to
                splitting (0 label conflicts).
              </li>
              <li>
                Live extraction status:{' '}
                <code className="font-mono text-warning">
                  {data.feature_schema?.live_status || 'blocked'}
                </code>{' '}
                — {data.feature_schema?.live_reason}
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

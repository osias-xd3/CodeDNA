import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { fetchHoldoutExamples, predictOfflineMetrics } from '../api/client.js';
import NoticeBanner from './NoticeBanner.jsx';

const LINE_FEATURES = [
  'loc',
  'lloc',
  'scloc',
  'comments',
  'single_comments',
  'multi_comments',
  'blanks',
];

const HALSTEAD_FEATURES = [
  'h1',
  'h2',
  'n1',
  'n2',
  'vocabulary',
  'length',
  'calculated_length',
  'volume',
  'difficulty',
  'effort',
  'time',
  'bugs',
];

function formatInputValue(num) {
  if (num === null || num === undefined) return '';
  return String(num);
}

function featuresMatchExample(inputs, example) {
  if (!example?.features) return false;
  for (const [key, orig] of Object.entries(example.features)) {
    const parsed = Number(inputs[key]);
    if (inputs[key] === '' || !Number.isFinite(parsed)) return false;
    if (Math.abs(parsed - Number(orig)) > 1e-9) return false;
  }
  return true;
}

export default function PredictionLab({ offlineModelAvailable = false }) {
  const [bundle, setBundle] = useState(null);
  const [loadingExamples, setLoadingExamples] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [inputs, setInputs] = useState({});
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState(null);
  const [prediction, setPrediction] = useState(null);

  const loadExamples = useCallback(async (signal) => {
    setLoadingExamples(true);
    setLoadError(null);
    try {
      const data = await fetchHoldoutExamples(signal);
      setBundle(data);
      const first = data?.examples?.[0];
      if (first) {
        setSelectedId(first.id);
        setInputs(
          Object.fromEntries(
            Object.entries(first.features).map(([k, v]) => [k, formatInputValue(v)])
          )
        );
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setLoadError(err.message || 'Could not load holdout examples.');
      }
    } finally {
      setLoadingExamples(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadExamples(controller.signal);
    return () => controller.abort();
  }, [loadExamples]);

  const activeExample = useMemo(
    () => bundle?.examples?.find((e) => e.id === selectedId) || null,
    [bundle, selectedId]
  );

  const isUnmodified = useMemo(
    () => featuresMatchExample(inputs, activeExample),
    [inputs, activeExample]
  );

  const handleSelectExample = (id) => {
    const next = bundle?.examples?.find((e) => e.id === id);
    if (!next) return;
    setSelectedId(id);
    setInputs(
      Object.fromEntries(
        Object.entries(next.features).map(([k, v]) => [k, formatInputValue(v)])
      )
    );
    setPrediction(null);
    setPredictError(null);
  };

  const handleInputChange = (name, value) => {
    setInputs((prev) => ({ ...prev, [name]: value }));
    setPrediction(null);
    setPredictError(null);
  };

  const handleReset = () => {
    if (activeExample) handleSelectExample(activeExample.id);
  };

  const handlePredict = async () => {
    setPredictError(null);
    const ordered = bundle?.ordered_features || [...LINE_FEATURES, ...HALSTEAD_FEATURES];
    const numericFeatures = {};
    for (const key of ordered) {
      const raw = inputs[key];
      if (raw === undefined || String(raw).trim() === '') {
        setPredictError(`Enter a finite numeric value for '${key}'.`);
        return;
      }
      const val = Number(raw);
      if (!Number.isFinite(val)) {
        setPredictError(`Feature '${key}' must be a finite number.`);
        return;
      }
      numericFeatures[key] = val;
    }

    setPredicting(true);
    try {
      const res = await predictOfflineMetrics(numericFeatures);
      setPrediction(res);
    } catch (err) {
      setPredictError(err.message || 'Offline inference failed.');
    } finally {
      setPredicting(false);
    }
  };

  const orderedFeatures = bundle?.ordered_features || [...LINE_FEATURES, ...HALSTEAD_FEATURES];
  const lineKeys = LINE_FEATURES.filter((k) => orderedFeatures.includes(k));
  const halsteadKeys = HALSTEAD_FEATURES.filter((k) => orderedFeatures.includes(k));

  const probNeg = prediction?.probabilities?.['0'];
  const probPos = prediction?.probabilities?.['1'];
  const matchesTruth =
    prediction !== null &&
    isUnmodified &&
    activeExample !== null &&
    prediction.prediction === activeExample.label;

  return (
    <section
      aria-labelledby="ml-prediction-lab-heading"
      className="rounded-lg border border-border bg-surface p-4 space-y-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 id="ml-prediction-lab-heading" className="text-sm font-semibold text-ink">
              ML Prediction Lab
            </h3>
            <span className="rounded border border-accent/40 bg-accent-dim px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-accent">
              Metric-based ML classification demonstration.
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            Runs the actual fitted <code className="font-mono text-ink">DecisionTree</code> pipeline
            (<code className="font-mono text-ink">ml/artifacts/model.joblib</code>) on ordered
            tabular CSV measurements. This is{' '}
            <strong className="text-ink">not</strong> live Python source-code classification (
            <code className="font-mono">live_validated: false</code>,{' '}
            <code className="font-mono">live_predictions_available: false</code>).
          </p>
        </div>
      </div>

      {loadingExamples ? (
        <div className="flex items-center gap-2 py-6 text-xs text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          Loading sealed holdout examples…
        </div>
      ) : loadError ? (
        <NoticeBanner variant="critical" title="Holdout examples unavailable">
          {loadError}
        </NoticeBanner>
      ) : !bundle?.available || !offlineModelAvailable ? (
        <NoticeBanner variant="warning" title="Offline Prediction Lab unavailable">
          {bundle?.reason ||
            'The fitted offline model artifact or holdout example file is unavailable in ml/artifacts/.'}
        </NoticeBanner>
      ) : (
        <>
          {/* Example selector & action bar */}
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-inset p-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="holdout-example-select"
                className="text-[11px] font-medium uppercase tracking-wider text-ink-dim"
              >
                Holdout Example
              </label>
              <select
                id="holdout-example-select"
                value={selectedId}
                onChange={(e) => handleSelectExample(e.target.value)}
                className="rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
              >
                {bundle.examples.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} — {ex.label_name}
                  </option>
                ))}
              </select>
              {activeExample && (
                <span className="rounded border border-border bg-surface px-2 py-1 font-mono text-[11px] text-ink-muted">
                  {isUnmodified
                    ? `Ground truth: ${activeExample.label} (${activeExample.label_name})`
                    : 'Modified values (no ground-truth label)'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                onClick={handlePredict}
                disabled={predicting}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-semibold text-canvas hover:brightness-110 active:translate-y-px disabled:opacity-60 transition cursor-pointer"
              >
                {predicting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Running…
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    Run Prediction
                  </>
                )}
              </button>
            </div>
          </div>

          {predictError && (
            <NoticeBanner variant="critical" title="Prediction error">
              {predictError}
            </NoticeBanner>
          )}

          {/* Prediction Result */}
          {prediction && (
            <div className="grid grid-cols-1 gap-3 rounded-md border border-border-strong bg-surface-inset p-4 md:grid-cols-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-ink-dim">
                  Model Prediction ({prediction.selected_model})
                </p>
                <p
                  className={`mt-1 font-mono text-lg font-semibold ${
                    prediction.prediction === 1 ? 'text-warning' : 'text-success'
                  }`}
                >
                  {prediction.prediction} — {prediction.label}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-ink-dim">
                  scope: {prediction.scope} · live_validated: {String(prediction.live_validated)}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-ink-dim">
                  Class Probabilities (predict_proba)
                </p>
                <div className="mt-1.5 space-y-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">0 (Non-smelly)</span>
                    <span className="text-ink">
                      {probNeg !== undefined ? `${(probNeg * 100).toFixed(1)}%` : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full bg-success transition-all"
                      style={{ width: `${(probNeg || 0) * 100}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-muted">1 (Long Method)</span>
                    <span className="text-ink">
                      {probPos !== undefined ? `${(probPos * 100).toFixed(1)}%` : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full bg-warning transition-all"
                      style={{ width: `${(probPos || 0) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-medium uppercase tracking-wider text-ink-dim">
                  Dataset Ground Truth
                </p>
                {isUnmodified && activeExample ? (
                  <div className="mt-1 space-y-1">
                    <p className="font-mono text-sm font-semibold text-ink">
                      {activeExample.label} — {activeExample.label_name}
                    </p>
                    <p
                      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] ${
                        matchesTruth
                          ? 'border-success/40 bg-success-dim text-success'
                          : 'border-critical/40 bg-critical-dim text-critical'
                      }`}
                    >
                      {matchesTruth ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Matches label
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Misclassified (real error)
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-ink-muted">
                    Feature values were edited. Known ground-truth label does not apply to synthetic
                    inputs.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Feature inputs */}
          <div className="space-y-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-dim mb-2">
                Line Metrics ({lineKeys.length})
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {lineKeys.map((key) => (
                  <label
                    key={key}
                    className="flex flex-col gap-1 rounded border border-border bg-surface-inset px-2.5 py-1.5"
                  >
                    <span className="font-mono text-[10px] text-ink-dim truncate" title={key}>
                      {key}
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={inputs[key] ?? ''}
                      onChange={(e) => handleInputChange(key, e.target.value)}
                      className="w-full bg-transparent font-mono text-xs text-ink tabular-nums focus:outline-none focus:text-accent"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-dim mb-2">
                Halstead Metrics ({halsteadKeys.length})
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {halsteadKeys.map((key) => (
                  <label
                    key={key}
                    className="flex flex-col gap-1 rounded border border-border bg-surface-inset px-2.5 py-1.5"
                  >
                    <span className="font-mono text-[10px] text-ink-dim truncate" title={key}>
                      {key}
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={inputs[key] ?? ''}
                      onChange={(e) => handleInputChange(key, e.target.value)}
                      className="w-full bg-transparent font-mono text-xs text-ink tabular-nums focus:outline-none focus:text-accent"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-ink-dim leading-relaxed">
            Selection rule: {bundle.selection_rule} · {bundle.attribution}
          </p>
        </>
      )}
    </section>
  );
}

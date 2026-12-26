import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, XCircle } from 'lucide-react';
import { fetchHoldoutExamples, fetchReferenceExplanation, predictOfflineMetrics } from '../api/client.js';
import AnimatedButton from './AnimatedButton.jsx';
import ExplainabilityPanel from './ExplainabilityPanel.jsx';
import NoticeBanner from './NoticeBanner.jsx';
import ReliabilityPanel from './ReliabilityPanel.jsx';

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

const FEATURE_HINTS = {
  loc: 'Physical lines of code',
  lloc: 'Logical lines of code',
  scloc: 'Source code lines (excl. comments/blanks)',
  comments: 'Total comment lines',
  single_comments: 'Single-line comment count',
  multi_comments: 'Multiline string/comment lines',
  blanks: 'Blank line count',
  h1: 'Distinct operators',
  h2: 'Distinct operands',
  n1: 'Total operators',
  n2: 'Total operands',
  vocabulary: 'Halstead vocabulary (h1 + h2)',
  length: 'Program length (n1 + n2)',
  calculated_length: 'Estimated program length',
  volume: 'Halstead volume',
  difficulty: 'Halstead difficulty',
  effort: 'Halstead effort',
  time: 'Estimated programming time',
  bugs: 'Estimated delivered bugs',
};

const DEFAULT_THRESHOLD = 0.5;

const FALLBACK_MODELS = [
  { id: 'decision_tree', display_name: 'Decision Tree', is_default: true, available: true },
  { id: 'logistic_regression', display_name: 'Logistic Regression', is_default: false, available: false },
  { id: 'random_forest', display_name: 'Random Forest', is_default: false, available: false },
  { id: 'knn', display_name: 'K-Nearest Neighbors', is_default: false, available: false },
  { id: 'svm', display_name: 'Support Vector Machine', is_default: false, available: false },
];

function formatInputValue(num) {
  if (num === null || num === undefined) return '';
  return String(num);
}

function formatThreshold(val) {
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(2) : '0.50';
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

export default function PredictionLab({
  offlineModelAvailable = false,
  availableModels = [],
  defaultModelId = 'decision_tree',
}) {
  const modelOptions = useMemo(
    () => (Array.isArray(availableModels) && availableModels.length > 0 ? availableModels : FALLBACK_MODELS),
    [availableModels]
  );

  const [bundle, setBundle] = useState(null);
  const [loadingExamples, setLoadingExamples] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [selectedModel, setSelectedModel] = useState(defaultModelId);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [inputs, setInputs] = useState({});
  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [referenceExplanation, setReferenceExplanation] = useState(null);
  const [loadingReference, setLoadingReference] = useState(false);
  const [referenceError, setReferenceError] = useState(null);

  useEffect(() => {
    setSelectedModel((prev) =>
      modelOptions.some((m) => m.id === prev) ? prev : defaultModelId
    );
  }, [modelOptions, defaultModelId]);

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

  const activeModelMeta = useMemo(
    () => modelOptions.find((m) => m.id === selectedModel) || null,
    [modelOptions, selectedModel]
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
    setReferenceExplanation(null);
    setReferenceError(null);
  };

  const handleSelectModel = (modelId) => {
    setSelectedModel(modelId);
    setPrediction(null);
    setPredictError(null);
    setReferenceExplanation(null);
    setReferenceError(null);
  };

  const handleInputChange = (name, value) => {
    setInputs((prev) => ({ ...prev, [name]: value }));
    setPrediction(null);
    setPredictError(null);
    setReferenceExplanation(null);
    setReferenceError(null);
  };

  const handleReset = () => {
    if (activeExample) handleSelectExample(activeExample.id);
    setSelectedModel(defaultModelId);
    setThreshold(DEFAULT_THRESHOLD);
  };

  const handlePredict = async () => {
    setPredictError(null);
    if (activeModelMeta && !activeModelMeta.available) {
      setPredictError(
        activeModelMeta.reason || `Model '${selectedModel}' is currently unavailable.`
      );
      return;
    }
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
    setReferenceExplanation(null);
    setReferenceError(null);
    try {
      const res = await predictOfflineMetrics(numericFeatures, {
        model_id: selectedModel,
        threshold,
      });
      setPrediction(res);
    } catch (err) {
      setPredictError(err.message || 'Offline inference failed.');
    } finally {
      setPredicting(false);
    }
  };

  const handleLoadReferenceExplanation = async () => {
    const ordered = bundle?.ordered_features || [...LINE_FEATURES, ...HALSTEAD_FEATURES];
    const numericFeatures = {};
    for (const key of ordered) {
      const val = Number(inputs[key]);
      if (inputs[key] === '' || !Number.isFinite(val)) {
        setReferenceError(`Feature '${key}' must be a finite number.`);
        return;
      }
      numericFeatures[key] = val;
    }
    setLoadingReference(true);
    setReferenceError(null);
    try {
      const ref = await fetchReferenceExplanation(numericFeatures, {
        model_id: 'decision_tree',
        threshold,
      });
      setReferenceExplanation(ref);
    } catch (err) {
      setReferenceError(err.message || 'Could not load Decision Tree reference explanation.');
    } finally {
      setLoadingReference(false);
    }
  };

  const orderedFeatures = bundle?.ordered_features || [...LINE_FEATURES, ...HALSTEAD_FEATURES];
  const lineKeys = LINE_FEATURES.filter((k) => orderedFeatures.includes(k));
  const halsteadKeys = HALSTEAD_FEATURES.filter((k) => orderedFeatures.includes(k));

  const probNeg = prediction?.probabilities?.['0'];
  const probPos =
    prediction?.positive_probability !== undefined
      ? prediction.positive_probability
      : prediction?.probabilities?.['1'];

  // Avoid API calls while dragging the slider: preview locally against the returned probability.
  const isThresholdPreview =
    prediction !== null && Math.abs(threshold - Number(prediction.threshold ?? DEFAULT_THRESHOLD)) > 1e-9;
  const effectivePrediction =
    prediction === null
      ? null
      : isThresholdPreview && typeof probPos === 'number'
        ? probPos >= threshold
          ? 1
          : 0
        : prediction.prediction;
  const effectiveLabel =
    effectivePrediction === 1 ? 'Long Method' : effectivePrediction === 0 ? 'Non-smelly' : '—';

  const matchesTruth =
    effectivePrediction !== null &&
    isUnmodified &&
    activeExample !== null &&
    effectivePrediction === activeExample.label;

  return (
    <section
      id="prediction-lab"
      aria-labelledby="ml-prediction-lab-heading"
      className="border-t border-border pt-10 space-y-5"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
          Interactive demonstration
        </p>
        <h3 id="ml-prediction-lab-heading" className="text-[20px] font-medium tracking-[-0.02em] text-ink">
          ML Prediction <span className="font-serif italic font-normal">Lab</span>
        </h3>
        <p className="max-w-2xl text-[13px] text-ink-muted leading-relaxed">
          <span className="font-medium text-ink">Metric-based ML classification demonstration.</span>{' '}
          Runs any saved pipeline under{' '}
          <code className="font-mono text-[12px] text-ink">ml/artifacts/models/</code> on 19 tabular
          metrics with an adjustable classification threshold. Live Python source classification
          remains disabled (<code className="font-mono text-[12px]">live_validated: false</code>,{' '}
          <code className="font-mono text-[12px]">live_predictions_available: false</code>).
        </p>
      </div>

      {loadingExamples ? (
        <div className="flex items-center gap-2 py-6 text-[13px] text-ink-muted">
          <Loader2 className="h-4 w-4 animate-spin text-ink" aria-hidden="true" />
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
        <div className="border border-border bg-surface">
          {/* Primary row & action bar */}
          <div className="flex flex-col gap-3 border-b border-border px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="holdout-example-select" className="text-[12px] text-ink-dim">
                Holdout row
              </label>
              <select
                id="holdout-example-select"
                value={selectedId}
                onChange={(e) => handleSelectExample(e.target.value)}
                className="rounded-[2px] border border-border-strong bg-bg px-2.5 py-1.5 font-mono text-[12px] text-ink"
              >
                {bundle.examples.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} · {ex.label_name}
                  </option>
                ))}
              </select>
              {activeExample && (
                <span className="font-mono text-[11.5px] text-ink-muted">
                  {isUnmodified
                    ? `Actual: ${activeExample.label} (${activeExample.label_name})`
                    : 'Modified — no ground truth'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
              <AnimatedButton
                size="sm"
                onClick={handlePredict}
                disabled={predicting || (activeModelMeta && !activeModelMeta.available)}
              >
                {predicting ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Running…
                  </span>
                ) : (
                  'Run prediction'
                )}
              </AnimatedButton>
            </div>
          </div>

          {/* Model selection & threshold control bar */}
          <div className="grid grid-cols-1 gap-4 border-b border-border bg-bg/50 px-4 py-3 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:items-center">
            <div className="flex flex-col gap-1">
              <label htmlFor="prediction-model-select" className="text-[11px] uppercase tracking-[0.06em] text-ink-dim">
                ML Model
              </label>
              <select
                id="prediction-model-select"
                value={selectedModel}
                onChange={(e) => handleSelectModel(e.target.value)}
                className="rounded-[2px] border border-border-strong bg-surface px-2.5 py-1.5 font-mono text-[12px] text-ink"
              >
                {modelOptions.map((model) => (
                  <option key={model.id} value={model.id} disabled={!model.available}>
                    {model.display_name}
                    {model.is_default ? ' — Default' : ''}
                    {!model.available ? ' (unavailable)' : ''}
                  </option>
                ))}
              </select>
              {activeModelMeta && !activeModelMeta.available && (
                <p className="text-[11px] text-warn">{activeModelMeta.reason}</p>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="prediction-threshold-slider" className="text-[11px] uppercase tracking-[0.06em] text-ink-dim">
                  Classification threshold
                </label>
                <div className="flex items-center gap-2 font-mono text-[12px] tabular-nums">
                  <span className="text-ink">{formatThreshold(threshold)}</span>
                  <button
                    type="button"
                    onClick={() => setThreshold(DEFAULT_THRESHOLD)}
                    disabled={Math.abs(threshold - DEFAULT_THRESHOLD) < 1e-9}
                    className="text-[11px] text-ink-dim hover:text-ink disabled:opacity-40 disabled:cursor-default cursor-pointer transition-colors"
                  >
                    Reset 0.50
                  </button>
                </div>
              </div>
              <input
                id="prediction-threshold-slider"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full accent-[#F5F5F5] cursor-pointer"
                aria-valuetext={`${formatThreshold(threshold)} probability cutoff`}
              />
              <p className="text-[11px] text-ink-dim leading-snug">
                Lower threshold increases sensitivity (more Long Method detections); higher threshold
                reduces positive predictions. Changing threshold updates classification only — not
                the model probability.
              </p>
            </div>
          </div>

          {predictError && (
            <NoticeBanner variant="critical" title="Prediction error" className="border-b border-border">
              {predictError}
            </NoticeBanner>
          )}

          {prediction && (
            <div className="border-b border-border bg-elevated">
              <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-y-0 md:divide-x">
                <div className="px-4 py-4">
                  <p className="text-[11px] text-ink-dim">
                    {prediction.display_name || prediction.selected_model} · threshold{' '}
                    <span className="font-mono tabular-nums text-ink-muted">
                      {formatThreshold(threshold)}
                    </span>
                  </p>
                  <p
                    className={`mt-1.5 font-mono text-[19px] font-medium ${
                      effectivePrediction === 1 ? 'text-warn' : 'text-ink'
                    }`}
                  >
                    {effectivePrediction} · {effectiveLabel}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-ink-dim">
                    {isThresholdPreview
                      ? `Preview from server p=${typeof probPos === 'number' ? probPos.toFixed(4) : '—'} — click Run prediction to confirm`
                      : `Confirmed · ${prediction.scope} · live_validated: ${String(prediction.live_validated)}`}
                  </p>
                </div>

                <div className="px-4 py-4 space-y-2">
                  <p className="text-[11px] text-ink-dim">Class probabilities (predict_proba)</p>
                  <div className="space-y-1.5 font-mono text-[11.5px] tabular-nums">
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-ink-muted shrink-0">0 Clean</span>
                      <div className="h-[5px] flex-1 bg-bg overflow-hidden">
                        <div
                          className="h-full bg-ink transition-[width] duration-300"
                          style={{ width: `${(probNeg || 0) * 100}%` }}
                        />
                      </div>
                      <span className="w-12 text-right text-ink">
                        {probNeg !== undefined ? `${(probNeg * 100).toFixed(1)}%` : '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-ink-muted shrink-0">1 Long</span>
                      <div className="relative h-[5px] flex-1 bg-bg overflow-hidden">
                        <div
                          className="h-full bg-ink-dim transition-[width] duration-300"
                          style={{ width: `${(probPos || 0) * 100}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-px bg-warn"
                          style={{ left: `${Math.min(100, Math.max(0, threshold * 100))}%` }}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="w-12 text-right text-ink">
                        {probPos !== undefined ? `${(probPos * 100).toFixed(1)}%` : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-4">
                  <p className="text-[11px] text-ink-dim">Dataset ground truth</p>
                  {isUnmodified && activeExample ? (
                    <div className="mt-1.5 space-y-1">
                      <p className="font-mono text-[14px] text-ink">
                        {activeExample.label} · {activeExample.label_name}
                      </p>
                      <p
                        className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${
                          matchesTruth ? 'text-ok' : 'text-err'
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
                            Misclassified at threshold {formatThreshold(threshold)}
                          </>
                        )}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[12px] text-ink-muted leading-relaxed">
                      Values edited — ground-truth label applies only to unmodified dataset rows.
                    </p>
                  )}
                </div>
              </div>
              {Array.isArray(prediction.warnings) && prediction.warnings.length > 0 && (
                <div className="border-t border-border px-4 py-2 text-[11px] text-ink-dim leading-relaxed">
                  {prediction.warnings[0]} {prediction.warnings[1]}
                </div>
              )}

              <ExplainabilityPanel
                explanation={prediction.explanation}
                referenceExplanation={referenceExplanation}
                loadingReference={loadingReference}
                referenceError={referenceError}
                onLoadReference={handleLoadReferenceExplanation}
                activeThreshold={threshold}
              />

              <ReliabilityPanel
                reliability={prediction.reliability}
                activeThreshold={threshold}
              />
            </div>
          )}

          <div className="divide-y divide-border bg-bg">
            <div>
              <div className="border-b border-border bg-surface px-4 py-1.5 text-[11px] text-ink-dim">
                Line metrics ({lineKeys.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-px bg-border">
                {lineKeys.map((key) => (
                  <label
                    key={key}
                    title={FEATURE_HINTS[key] || key}
                    className="group flex flex-col gap-0.5 bg-bg px-3 py-2 cursor-text transition-colors hover:bg-surface focus-within:bg-elevated focus-within:ring-1 focus-within:ring-inset focus-within:ring-ink"
                  >
                    <span className="font-mono text-[11px] text-ink-dim group-focus-within:text-ink transition-colors truncate">{key}</span>
                    <input
                      type="number"
                      step="any"
                      value={inputs[key] ?? ''}
                      onChange={(e) => handleInputChange(key, e.target.value)}
                      className="no-spin w-full bg-transparent font-mono text-[12.5px] text-ink tabular-nums focus:outline-none focus-visible:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="border-b border-border bg-surface px-4 py-1.5 text-[11px] text-ink-dim">
                Halstead metrics ({halsteadKeys.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-border">
                {halsteadKeys.map((key) => (
                  <label
                    key={key}
                    title={FEATURE_HINTS[key] || key}
                    className="group flex flex-col gap-0.5 bg-bg px-3 py-2 cursor-text transition-colors hover:bg-surface focus-within:bg-elevated focus-within:ring-1 focus-within:ring-inset focus-within:ring-ink"
                  >
                    <span className="font-mono text-[11px] text-ink-dim group-focus-within:text-ink transition-colors truncate">{key}</span>
                    <input
                      type="number"
                      step="any"
                      value={inputs[key] ?? ''}
                      onChange={(e) => handleInputChange(key, e.target.value)}
                      className="no-spin w-full bg-transparent font-mono text-[12.5px] text-ink tabular-nums focus:outline-none focus-visible:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-border bg-surface px-4 py-2 text-[11px] text-ink-dim leading-relaxed">
            {bundle.selection_rule} {bundle.attribution}
          </div>
        </div>
      )}
    </section>
  );
}

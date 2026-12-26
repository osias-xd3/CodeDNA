import { useState } from 'react';
import { ChevronDown, ChevronRight, ShieldAlert } from 'lucide-react';

export default function ReliabilityPanel({ reliability, activeThreshold }) {
  const [showLimitations, setShowLimitations] = useState(false);

  if (!reliability?.available) return null;

  const { distribution, disagreement, threshold_sensitivity: sens } = reliability;
  const thr = activeThreshold !== undefined ? Number(activeThreshold) : Number(disagreement?.threshold ?? 0.5);
  const margin = Number(sens?.sensitivity_margin ?? 0.05);

  // Recompute live display values from returned model probabilities when slider moves (0 extra API calls).
  const perModelLive = (disagreement?.per_model || []).map((m) => {
    if (!m.available || typeof m.positive_probability !== 'number') return m;
    const pred = m.positive_probability >= thr ? 1 : 0;
    return { ...m, prediction: pred, label: pred === 1 ? 'Long Method' : 'Non-smelly', threshold: thr };
  });
  const evalModels = perModelLive.filter((m) => m.available);
  const posCount = evalModels.filter((m) => m.prediction === 1).length;
  const negCount = evalModels.filter((m) => m.prediction === 0).length;
  const mixed = evalModels.length > 1 && posCount > 0 && negCount > 0;
  const unanimous = evalModels.length > 1 && !mixed;

  const selProb = Number(sens?.positive_probability ?? 0);
  const distance = Math.abs(selProb - thr);
  const curPred = selProb >= thr ? 1 : 0;
  const lowThr = Math.max(0, thr - margin);
  const highThr = Math.min(1, thr + margin);
  const flipsInMargin = (selProb >= lowThr ? 1 : 0) !== curPred || (selProb >= highThr ? 1 : 0) !== curPred;

  const distStatus = distribution?.status || 'unavailable';
  const isDistUnusual = distStatus === 'unusual' || distStatus === 'invalid_features';
  const isDistModerate = distStatus === 'moderate_deviation';

  return (
    <div className="border-t border-border bg-bg/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 text-ink-dim" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">
            Prediction Reliability Diagnostics
          </span>
        </div>
        <span className="text-[11px] text-ink-dim">
          Separate signals — no composite confidence score
        </span>
      </div>

      <div className="px-4 py-4 space-y-5">
        {/* 1. Training-distribution compatibility */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-[12.5px] font-medium text-ink">
              1. Training-distribution compatibility
            </h4>
            <span
              className={`font-mono text-[11px] ${
                isDistUnusual ? 'text-warn' : isDistModerate ? 'text-ink-muted' : 'text-ink-dim'
              }`}
            >
              {distribution?.available
                ? distribution.flagged_feature_count === 0
                  ? 'Within reference (0 flagged)'
                  : `${distribution.flagged_feature_count} flagged vs. 653-row training profile`
                : 'Unavailable'}
            </span>
          </div>

          {distribution?.outside_training_range?.length > 0 && (
            <div className="overflow-x-auto border border-warn/40 bg-warn/5">
              <table className="w-full text-left font-mono text-[11px] tabular-nums">
                <thead className="border-b border-warn/30 text-warn">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Outside training range</th>
                    <th className="px-3 py-1.5 font-medium text-right">Value</th>
                    <th className="px-3 py-1.5 font-medium text-right">Training [min, max]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 text-ink-muted">
                  {distribution.outside_training_range.map((item) => (
                    <tr key={item.feature}>
                      <td className="px-3 py-1.5 text-ink">{item.feature}</td>
                      <td className="px-3 py-1.5 text-right text-warn">{item.value}</td>
                      <td className="px-3 py-1.5 text-right">
                        [{item.training_min}, {item.training_max}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {distribution?.outside_iqr_fence?.length > 0 && (
            <div className="overflow-x-auto border border-border bg-bg">
              <table className="w-full text-left font-mono text-[11px] tabular-nums">
                <thead className="border-b border-border bg-surface text-ink-dim">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Outside 1.5×IQR fence</th>
                    <th className="px-3 py-1.5 font-medium text-right">Value</th>
                    <th className="px-3 py-1.5 font-medium text-right">Fence [low, high]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-ink-muted">
                  {distribution.outside_iqr_fence.map((item) => (
                    <tr key={item.feature}>
                      <td className="px-3 py-1.5 text-ink">{item.feature}</td>
                      <td className="px-3 py-1.5 text-right">{item.value}</td>
                      <td className="px-3 py-1.5 text-right">
                        [{Number(item.fence_low).toFixed(2)}, {Number(item.fence_high).toFixed(2)}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {distribution?.available && distribution.flagged_feature_count === 0 && (
            <p className="text-[12px] text-ink-muted">
              No unusual marginal feature values detected against the 653-row training partition.
            </p>
          )}
        </div>

        {/* 2. Multi-model disagreement */}
        <div className="space-y-2 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-[12.5px] font-medium text-ink">
              2. Multi-model disagreement (threshold {thr.toFixed(2)})
            </h4>
            <span className={`font-mono text-[11px] ${mixed ? 'text-warn' : 'text-ink-dim'}`}>
              {mixed
                ? `Mixed: ${posCount} Long vs. ${negCount} Clean`
                : unanimous
                  ? `Unanimous (${evalModels.length}/${disagreement?.total_models || 5}): ${posCount > 0 ? 'Long Method' : 'Non-smelly'}`
                  : `${evalModels.length} evaluated`}
            </span>
          </div>

          <div className="divide-y divide-border border border-border bg-bg font-mono text-[11.5px] tabular-nums">
            {perModelLive.map((m) => (
              <div
                key={m.id}
                className={`grid grid-cols-[minmax(0,150px)_1fr_58px_90px] items-center gap-3 px-3 py-2 ${
                  m.is_selected ? 'bg-elevated' : ''
                }`}
              >
                <span className={`font-sans truncate ${m.is_selected ? 'font-medium text-ink' : 'text-ink-muted'}`}>
                  {m.display_name}
                  {m.is_selected ? ' · active' : ''}
                </span>
                {m.available ? (
                  <>
                    <div className="relative h-[5px] bg-surface overflow-hidden">
                      <div
                        className={`h-full ${m.is_selected ? 'bg-ink' : 'bg-ink-dim'}`}
                        style={{ width: `${Math.min(100, Math.max(0, m.positive_probability * 100))}%` }}
                      />
                      <div
                        className="absolute inset-y-0 w-px bg-warn"
                        style={{ left: `${Math.min(100, Math.max(0, thr * 100))}%` }}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="text-right text-ink">
                      {(m.positive_probability * 100).toFixed(1)}%
                    </span>
                    <span className={`text-right ${m.prediction === 1 ? 'text-warn' : 'text-ink-muted'}`}>
                      {m.prediction === 1 ? 'Long Method' : 'Non-smelly'}
                    </span>
                  </>
                ) : (
                  <span className="col-span-3 text-ink-dim">Unavailable ({m.reason})</span>
                )}
              </div>
            ))}
          </div>

          {disagreement?.probability_range && (
            <p className="font-mono text-[11px] text-ink-dim tabular-nums">
              Probability range across evaluated models: {(disagreement.probability_range.min * 100).toFixed(1)}%–
              {(disagreement.probability_range.max * 100).toFixed(1)}% (spread{' '}
              {(disagreement.probability_range.spread * 100).toFixed(1)} pp)
            </p>
          )}
        </div>

        {/* 3. Threshold sensitivity */}
        <div className="space-y-2 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-[12.5px] font-medium text-ink">
              3. Threshold sensitivity (heuristic ±{margin.toFixed(2)} margin)
            </h4>
            <span className={`font-mono text-[11px] ${flipsInMargin ? 'text-warn' : 'text-ink-dim'}`}>
              {flipsInMargin
                ? `Sensitive · flips within [${lowThr.toFixed(2)}, ${highThr.toFixed(2)}]`
                : `Distance ${distance.toFixed(4)} > ${margin.toFixed(2)}`}
            </span>
          </div>

          <div className="relative h-2 w-full bg-surface overflow-hidden">
            <div
              className="absolute inset-y-0 bg-warn/20"
              style={{
                left: `${lowThr * 100}%`,
                width: `${(highThr - lowThr) * 100}%`,
              }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-y-0 w-0.5 bg-warn"
              style={{ left: `${Math.min(100, Math.max(0, thr * 100))}%` }}
              aria-hidden="true"
            />
            <div
              className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-ink"
              style={{ left: `${Math.min(100, Math.max(0, selProb * 100))}%` }}
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-dim tabular-nums">
            <span>p = {selProb.toFixed(4)}</span>
            <span>threshold = {thr.toFixed(2)}</span>
            <span>|p − t| = {distance.toFixed(4)}</span>
          </div>
        </div>

        {/* Limitations toggle */}
        <div className="border-t border-border/70 pt-2.5">
          <button
            type="button"
            onClick={() => setShowLimitations((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            {showLimitations ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Diagnostic methodology &amp; limitations
          </button>

          {showLimitations && (
            <ul className="mt-2.5 space-y-1 text-[11px] text-ink-dim list-disc pl-5 leading-relaxed">
              {(reliability.limitations || []).map((note, idx) => (
                <li key={`top-${idx}`}>{note}</li>
              ))}
              {(distribution?.limitations || []).map((note, idx) => (
                <li key={`dist-${idx}`}>{note}</li>
              ))}
              {(disagreement?.limitations || []).map((note, idx) => (
                <li key={`dis-${idx}`}>{note}</li>
              ))}
              {(sens?.limitations || []).map((note, idx) => (
                <li key={`sen-${idx}`}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

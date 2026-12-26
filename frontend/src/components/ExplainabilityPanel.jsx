import { useState } from 'react';
import { ChevronDown, ChevronRight, GitBranch, Loader2 } from 'lucide-react';

export default function ExplainabilityPanel({
  explanation,
  referenceExplanation,
  loadingReference = false,
  referenceError = null,
  onLoadReference,
  activeThreshold,
}) {
  const [showTechnical, setShowTechnical] = useState(false);
  const [showAllImportances, setShowAllImportances] = useState(false);

  if (!explanation) return null;

  const active = explanation.available ? explanation : referenceExplanation;
  const isReferenceView = !explanation.available && Boolean(referenceExplanation?.available);

  const importances = active?.global_feature_importance || [];
  const visibleImportances = showAllImportances
    ? importances
    : importances.filter((item) => item.importance > 0);
  const maxImportance = Math.max(
    ...importances.map((item) => item.importance),
    0.0001
  );

  const displayThreshold =
    activeThreshold !== undefined ? Number(activeThreshold) : Number(active?.threshold ?? 0.5);
  const derivedPred =
    active?.available && typeof active.positive_probability === 'number'
      ? active.positive_probability >= displayThreshold
        ? 1
        : 0
      : active?.prediction;

  return (
    <div className="border-t border-border bg-bg/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-3.5 w-3.5 text-ink-dim" aria-hidden="true" />
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted">
            Explainable AI — Decision Path
          </span>
          {isReferenceView && (
            <span className="font-mono text-[10.5px] text-warn">
              separate Decision Tree reference
            </span>
          )}
        </div>

        {!explanation.available && explanation.reference_explanation_supported && !referenceExplanation && (
          <button
            type="button"
            onClick={onLoadReference}
            disabled={loadingReference}
            className="inline-flex items-center gap-1.5 border border-border-strong bg-bg px-2.5 py-1 text-[11.5px] text-ink hover:bg-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingReference && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            Inspect Decision Tree reference
          </button>
        )}
      </div>

      {!explanation.available && !isReferenceView && (
        <div className="px-4 py-4 space-y-2 text-[12.5px] text-ink-muted">
          <p>{explanation.reason}</p>
          {referenceError && <p className="text-[12px] text-err">{referenceError}</p>}
          <p className="text-[11.5px] text-ink-dim">
            {explanation.limitations?.[0] ||
              'Exact decision-path explanations are never fabricated for non-tree models.'}
          </p>
        </div>
      )}

      {active?.available && (
        <div className="px-4 py-4 space-y-4">
          <p className="text-[12.5px] text-ink-muted leading-relaxed">
            {isReferenceView && (
              <strong className="text-warn font-medium mr-1">
                Reference model (Decision Tree — not the selected {explanation.model_id}):
              </strong>
            )}
            Followed <span className="font-mono text-ink">{active.path_length}</span> decision{' '}
            {active.path_length === 1 ? 'node' : 'nodes'} to leaf{' '}
            <span className="font-mono text-ink">{active.leaf?.node_id}</span> (
            <span className="font-mono text-ink">{active.leaf?.n_node_samples}</span> training rows),
            yielding P(Long Method) ={' '}
            <span className="font-mono text-ink tabular-nums">
              {Number(active.positive_probability).toFixed(4)}
            </span>{' '}
            vs. classification threshold{' '}
            <span className="font-mono text-ink tabular-nums">{displayThreshold.toFixed(2)}</span>{' '}
            →{' '}
            <span className={`font-mono font-medium ${derivedPred === 1 ? 'text-warn' : 'text-ink'}`}>
              {derivedPred} ({derivedPred === 1 ? 'Long Method' : 'Non-smelly'})
            </span>
            .
          </p>

          {/* Ordered compact decision path */}
          <ol className="divide-y divide-border border border-border bg-bg">
            {active.steps.map((step) => (
              <li
                key={step.node_id}
                className="flex flex-col gap-1 px-3.5 py-2.5 text-[12px] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <span className="font-mono text-[11px] text-ink-dim tabular-nums w-5 shrink-0">
                    {step.step}.
                  </span>
                  <span className="font-mono font-medium text-ink">{step.feature}</span>
                  <span className="font-mono text-ink-muted tabular-nums">
                    = {step.observed_value}
                  </span>
                  <span className="font-mono text-ink-dim">{step.operator}</span>
                  <span className="font-mono text-ink-muted tabular-nums">
                    {Number(step.split_threshold).toFixed(4)}
                  </span>
                  <span className="text-[11px] text-ink-dim">(learned split)</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-ink-dim tabular-nums shrink-0 pl-7 sm:pl-0">
                  <span>{step.branch} → n{step.next_node_id}</span>
                  <span>{step.n_node_samples} rows</span>
                  <span>P(1) {Number(step.node_positive_probability).toFixed(2)}</span>
                </div>
              </li>
            ))}
            <li className="flex flex-wrap items-center justify-between gap-2 bg-elevated px-3.5 py-2.5 font-mono text-[11.5px]">
              <span className="text-ink">
                Leaf {active.leaf?.node_id} · {active.leaf?.n_node_samples} training rows
              </span>
              <span className={derivedPred === 1 ? 'text-warn font-medium' : 'text-ink font-medium'}>
                P(1) = {Number(active.leaf?.positive_probability).toFixed(4)} →{' '}
                {derivedPred === 1 ? 'Long Method' : 'Non-smelly'}
              </span>
            </li>
          </ol>

          {/* Grounded refactoring suggestions */}
          {Array.isArray(active.recommendations) && active.recommendations.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-dim">
                Path-linked refactoring hints (rule-based, not guaranteed)
              </p>
              <ul className="space-y-1 text-[12px] text-ink-muted list-disc pl-5">
                {active.recommendations.map((rec, idx) => (
                  <li key={`${rec.feature}-${idx}`}>{rec.suggestion}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Expandable technical details + global Gini importance */}
          <div className="border-t border-border/70 pt-2.5">
            <button
              type="button"
              onClick={() => setShowTechnical((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              {showTechnical ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Global feature importance (entire tree) &amp; limitations
            </button>

            {showTechnical && (
              <div className="mt-3 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-dim">
                    <span>
                      Global Gini importance across all 653 training rows (NOT local SHAP values)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllImportances((v) => !v)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showAllImportances ? 'Hide zeros' : 'Show all 19'}
                    </button>
                  </div>
                  <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                    {visibleImportances.map((item) => (
                      <div key={item.feature} className="flex items-center gap-2.5">
                        <span className="w-36 truncate text-ink-muted shrink-0">
                          {item.feature}
                          {item.in_current_path ? ' *' : ''}
                        </span>
                        <div className="h-[5px] flex-1 bg-surface overflow-hidden">
                          <div
                            className={`h-full ${item.in_current_path ? 'bg-ink' : 'bg-ink-dim'}`}
                            style={{ width: `${(item.importance / maxImportance) * 100}%` }}
                          />
                        </div>
                        <span className="w-14 text-right text-ink">
                          {item.importance.toFixed(4)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10.5px] text-ink-dim">
                    * Feature appears along the current prediction&apos;s decision path.
                  </p>
                </div>

                <ul className="space-y-1 text-[11px] text-ink-dim list-disc pl-5 leading-relaxed">
                  {(active.limitations || []).map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

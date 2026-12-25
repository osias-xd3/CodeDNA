export default function StatCard({
  label,
  value,
  sublabel = null,
  delta = null,
  deltaTone = 'neutral',
  valueTone = 'default',
}) {
  const deltaClasses = {
    positive: 'text-success bg-success-dim border-success/30',
    negative: 'text-critical bg-critical-dim border-critical/30',
    neutral: 'text-ink-muted bg-surface-inset border-border',
  };
  const valueClasses = {
    default: 'text-ink',
    positive: 'text-success',
    negative: 'text-critical',
    warning: 'text-warning',
    neutral: 'text-ink-muted',
  };

  return (
    <div className="rounded-lg border border-border bg-surface p-3.5 transition-colors hover:border-border-strong">
      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-dim truncate">
        {label}
      </p>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <span
          className={`font-mono text-xl font-semibold tabular-nums truncate ${
            valueClasses[valueTone] || valueClasses.default
          }`}
        >
          {value}
        </span>
        {delta !== null && (
          <span
            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
              deltaClasses[deltaTone] || deltaClasses.neutral
            }`}
          >
            {delta}
          </span>
        )}
      </div>
      {sublabel && <p className="mt-1 text-[11px] text-ink-muted truncate">{sublabel}</p>}
    </div>
  );
}

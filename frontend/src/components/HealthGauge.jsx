export default function HealthGauge({ score, severityCounts, scoreVersion = 'static-v1', status }) {
  const isAvailable = typeof score === 'number' && Number.isFinite(score);
  const clamped = isAvailable ? Math.max(0, Math.min(100, score)) : 0;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  let strokeColor = '#64748B';
  let label = 'Unavailable';
  let labelClass = 'text-ink-muted';
  if (isAvailable) {
    if (clamped >= 90) {
      strokeColor = '#34D399';
      label = 'Healthy';
      labelClass = 'text-success';
    } else if (clamped >= 70) {
      strokeColor = '#22D3EE';
      label = 'Good';
      labelClass = 'text-accent';
    } else if (clamped >= 50) {
      strokeColor = '#FBBF24';
      label = 'Needs Review';
      labelClass = 'text-warning';
    } else {
      strokeColor = '#F87171';
      label = 'High Risk';
      labelClass = 'text-critical';
    }
  } else if (status === 'invalid') {
    strokeColor = '#F87171';
    label = 'Syntax Error';
    labelClass = 'text-critical';
  } else if (status === 'partial') {
    strokeColor = '#FBBF24';
    label = 'Incomplete';
    labelClass = 'text-warning';
  }

  const low = severityCounts?.low ?? 0;
  const medium = severityCounts?.medium ?? 0;
  const high = severityCounts?.high ?? 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5 rounded-lg border border-border bg-surface p-4">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 124 124" className="h-full w-full -rotate-90" role="img" aria-label={isAvailable ? `Static health score ${clamped} out of 100` : 'Static health score unavailable'}>
          <circle cx="62" cy="62" r={radius} fill="none" stroke="#1F2A3F" strokeWidth="9" />
          {isAvailable && (
            <circle
              cx="62"
              cy="62"
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-3xl font-semibold tabular-nums text-ink">
            {isAvailable ? clamped : '—'}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-dim">
            / 100
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-ink-dim">
              Static Health Score
            </p>
            <p className={`text-sm font-semibold ${labelClass}`}>{label}</p>
          </div>
          <span className="rounded border border-border bg-surface-inset px-2 py-0.5 font-mono text-[11px] text-ink-muted">
            {scoreVersion}
          </span>
        </div>

        <p className="text-xs text-ink-muted leading-relaxed">
          Deterministic heuristic (not ML confidence): starts at 100 and deducts 5/low, 10/medium,
          20/high finding (floor 0).
        </p>

        {isAvailable && (
          <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs tabular-nums">
            <div className="rounded border border-border bg-surface-inset px-2.5 py-1.5">
              <span className="block text-[10px] text-ink-dim">LOW (−5)</span>
              <span className="text-accent">{low}</span>
              <span className="text-ink-dim ml-1">({low * -5})</span>
            </div>
            <div className="rounded border border-border bg-surface-inset px-2.5 py-1.5">
              <span className="block text-[10px] text-ink-dim">MED (−10)</span>
              <span className="text-warning">{medium}</span>
              <span className="text-ink-dim ml-1">({medium * -10})</span>
            </div>
            <div className="rounded border border-border bg-surface-inset px-2.5 py-1.5">
              <span className="block text-[10px] text-ink-dim">HIGH (−20)</span>
              <span className="text-critical">{high}</span>
              <span className="text-ink-dim ml-1">({high * -20})</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ScoreBar({ score, severityCounts, scoreVersion = 'static-v1', status }) {
  const isAvailable = typeof score === 'number' && Number.isFinite(score);
  const clamped = isAvailable ? Math.max(0, Math.min(100, score)) : 0;

  const low = severityCounts?.low ?? 0;
  const medium = severityCounts?.medium ?? 0;
  const high = severityCounts?.high ?? 0;

  const highLoss = Math.min(100, high * 20);
  const medLoss = Math.min(Math.max(0, 100 - highLoss), medium * 10);
  const lowLoss = Math.min(Math.max(0, 100 - highLoss - medLoss), low * 5);

  let statusLabel = 'Unavailable';
  let statusColor = 'text-ink-muted';
  if (isAvailable) {
    if (clamped >= 90) {
      statusLabel = 'Healthy';
      statusColor = 'text-ok';
    } else if (clamped >= 70) {
      statusLabel = 'Good';
      statusColor = 'text-ink';
    } else if (clamped >= 50) {
      statusLabel = 'Needs review';
      statusColor = 'text-warn';
    } else {
      statusLabel = 'High risk';
      statusColor = 'text-err';
    }
  } else if (status === 'invalid') {
    statusLabel = 'Syntax error';
    statusColor = 'text-err';
  } else if (status === 'partial') {
    statusLabel = 'Incomplete scan';
    statusColor = 'text-warn';
  }

  return (
    <div className="px-5 py-5 border-b border-border">
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <span
            className="font-mono text-[42px] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink"
            aria-label={isAvailable ? `Static health score ${clamped} out of 100` : 'Static health score unavailable'}
          >
            {isAvailable ? clamped : '—'}
          </span>
          <span className="font-mono text-[13px] text-ink-dim">/100</span>
          <span className={`ml-1 text-[13px] font-medium ${statusColor}`}>{statusLabel}</span>
        </div>
        <span className="font-mono text-[11px] text-ink-dim">{scoreVersion}</span>
      </div>

      {/* Monochrome linear 100-unit deduction bar (semantic color only on penalties) */}
      <div className="mt-3.5 flex h-[6px] w-full overflow-hidden bg-elevated" aria-hidden="true">
        {isAvailable ? (
          <>
            {clamped > 0 && (
              <div
                className="motion-safe-bar h-full bg-ink transition-[width] duration-500 ease-out"
                style={{ width: `${clamped}%` }}
              />
            )}
            {lowLoss > 0 && <div className="h-full bg-ink-dim" style={{ width: `${lowLoss}%` }} />}
            {medLoss > 0 && <div className="h-full bg-warn/85" style={{ width: `${medLoss}%` }} />}
            {highLoss > 0 && <div className="h-full bg-err/85" style={{ width: `${highLoss}%` }} />}
          </>
        ) : (
          <div className="h-full w-full bg-border" />
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-ink-dim">Heuristic deduction from 100 (not ML confidence)</span>
        {isAvailable && (
          <div className="flex items-center gap-3.5 font-mono text-[11px] tabular-nums">
            <span className={high > 0 ? 'text-err' : 'text-ink-dim'}>
              H {high} ({high * -20})
            </span>
            <span className={medium > 0 ? 'text-warn' : 'text-ink-dim'}>
              M {medium} ({medium * -10})
            </span>
            <span className={low > 0 ? 'text-ink-muted' : 'text-ink-dim'}>
              L {low} ({low * -5})
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

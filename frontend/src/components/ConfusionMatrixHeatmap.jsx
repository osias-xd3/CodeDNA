export default function ConfusionMatrixHeatmap({ matrix, positiveLabel = 1 }) {
  if (!matrix || matrix.length !== 2) {
    return (
      <p className="py-8 text-[12.5px] text-ink-dim">
        Confusion matrix unavailable for the selected candidate and split.
      </p>
    );
  }

  const tn = Number(matrix[0][0] || 0);
  const fp = Number(matrix[0][1] || 0);
  const fn = Number(matrix[1][0] || 0);
  const tp = Number(matrix[1][1] || 0);
  const maxCell = Math.max(1, tn, fp, fn, tp);
  const row0 = Math.max(1, tn + fp);
  const row1 = Math.max(1, fn + tp);
  const total = tn + fp + fn + tp;

  // Monochromatic silver-white intensity scaling
  const cellStyle = (value) => {
    const ratio = value / maxCell;
    const alpha = 0.03 + ratio * 0.24;
    return { backgroundColor: `rgba(245, 245, 245, ${alpha.toFixed(3)})` };
  };

  const cells = [
    { key: 'TN', value: tn, pct: (tn / row0) * 100, row: 0, col: 0 },
    { key: 'FP', value: fp, pct: (fp / row0) * 100, row: 0, col: 1 },
    { key: 'FN', value: fn, pct: (fn / row1) * 100, row: 1, col: 0 },
    { key: 'TP', value: tp, pct: (tp / row1) * 100, row: 1, col: 1 },
  ];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-[78px_1fr_1fr] gap-px bg-border border border-border">
        <div className="bg-surface px-2 py-2" />
        <div className="bg-surface px-3 py-2 text-center font-mono text-[11px] text-ink-dim">
          Pred 0 <span className="hidden sm:inline">(clean)</span>
        </div>
        <div className="bg-surface px-3 py-2 text-center font-mono text-[11px] text-ink-dim">
          Pred 1 <span className="hidden sm:inline">(long)</span>
        </div>

        {[0, 1].map((actualRow) => (
          <div key={actualRow} className="contents">
            <div className="flex items-center justify-end bg-surface px-3 py-4 font-mono text-[11px] text-ink-dim">
              Actual {actualRow}
            </div>
            {cells
              .filter((c) => c.row === actualRow)
              .map((cell) => {
                const isDiag = cell.row === cell.col;
                return (
                  <div
                    key={cell.key}
                    style={cellStyle(cell.value)}
                    className="flex flex-col items-center justify-center px-3 py-5 font-mono tabular-nums"
                  >
                    <span className="text-[10px] tracking-[0.08em] text-ink-muted">{cell.key}</span>
                    <span
                      className={`mt-1 text-[24px] font-medium leading-none ${
                        isDiag ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {cell.value}
                    </span>
                    <span className="mt-1 text-[11px] text-ink-dim">{cell.pct.toFixed(1)}%</span>
                  </div>
                );
              })}
          </div>
        ))}
      </div>

      <p className="font-mono text-[11px] text-ink-dim tabular-nums">
        n = {total} · row percentages · positive label = {positiveLabel} · scaled to max ({maxCell})
      </p>
    </div>
  );
}

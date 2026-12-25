const STYLES = {
  low: 'border-accent/40 bg-accent-dim text-accent',
  medium: 'border-warning/40 bg-warning-dim text-warning',
  high: 'border-critical/40 bg-critical-dim text-critical',
};

const LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export default function SeverityBadge({ severity }) {
  const key = STYLES[severity] ? severity : 'low';
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide ${STYLES[key]}`}
    >
      {LABELS[key]}
    </span>
  );
}

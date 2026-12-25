const STYLES = {
  low: { dot: 'bg-ink-muted', text: 'text-ink-muted', label: 'Low' },
  medium: { dot: 'bg-warn', text: 'text-warn', label: 'Medium' },
  high: { dot: 'bg-err', text: 'text-err', label: 'High' },
};

export default function SeverityBadge({ severity, compact = false }) {
  const cfg = STYLES[severity] || STYLES.low;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-nowrap ${cfg.text}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{compact ? cfg.label.slice(0, 3).toUpperCase() : cfg.label}</span>
    </span>
  );
}

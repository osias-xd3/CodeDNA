const TONES = {
  neutral: { dot: 'bg-ink-muted', text: 'text-ink-muted' },
  ok: { dot: 'bg-ok', text: 'text-ink-muted' },
  warn: { dot: 'bg-warn', text: 'text-warn' },
  err: { dot: 'bg-err', text: 'text-err' },
};

export default function StatusIndicator({ tone = 'neutral', label, className = '' }) {
  const cfg = TONES[tone] || TONES.neutral;
  return (
    <span className={`inline-flex items-center gap-2 text-[12px] whitespace-nowrap ${cfg.text} ${className}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

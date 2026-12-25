import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';

const VARIANTS = {
  info: {
    box: 'border-accent/35 bg-accent-dim/55 text-ink',
    icon: Info,
    iconColor: 'text-accent',
  },
  warning: {
    box: 'border-warning/35 bg-warning-dim/60 text-ink',
    icon: AlertTriangle,
    iconColor: 'text-warning',
  },
  critical: {
    box: 'border-critical/40 bg-critical-dim/65 text-ink',
    icon: AlertCircle,
    iconColor: 'text-critical',
  },
  success: {
    box: 'border-success/35 bg-success-dim/60 text-ink',
    icon: CheckCircle2,
    iconColor: 'text-success',
  },
};

export default function NoticeBanner({ variant = 'info', title, children, action = null }) {
  const cfg = VARIANTS[variant] || VARIANTS.info;
  const Icon = cfg.icon;
  return (
    <div
      role={variant === 'critical' ? 'alert' : 'status'}
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs leading-relaxed ${cfg.box}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
        <div className="space-y-0.5">
          {title && <p className="font-semibold text-ink">{title}</p>}
          <div className="text-ink-muted">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0 pl-6 sm:pl-0">{action}</div>}
    </div>
  );
}

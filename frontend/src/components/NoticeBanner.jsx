import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const VARIANTS = {
  info: { bar: 'border-l-ink-muted bg-surface', icon: Info, iconColor: 'text-ink-muted' },
  warning: { bar: 'border-l-warn bg-warn/[0.06]', icon: AlertTriangle, iconColor: 'text-warn' },
  critical: { bar: 'border-l-err bg-err/[0.07]', icon: AlertCircle, iconColor: 'text-err' },
  success: { bar: 'border-l-ok bg-ok/[0.06]', icon: CheckCircle2, iconColor: 'text-ok' },
};

export default function NoticeBanner({ variant = 'info', title, children, action = null, className = '' }) {
  const cfg = VARIANTS[variant] || VARIANTS.info;
  const Icon = cfg.icon;
  return (
    <div
      role={variant === 'critical' ? 'alert' : 'status'}
      className={`flex flex-col gap-2 border-l-2 px-4 py-2.5 text-[12.5px] leading-relaxed sm:flex-row sm:items-center sm:justify-between ${cfg.bar} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
        <div className="min-w-0">
          {title && <span className="font-medium text-ink mr-1.5">{title}</span>}
          <span className="text-ink-muted">{children}</span>
        </div>
      </div>
      {action && <div className="shrink-0 pl-6 sm:pl-0">{action}</div>}
    </div>
  );
}

import { ArrowRight } from 'lucide-react';

export default function AnimatedButton({
  children,
  variant = 'primary',
  size = 'md',
  arrow = false,
  className = '',
  type = 'button',
  ...props
}) {
  const sizeClass =
    size === 'sm'
      ? 'px-3.5 py-1.5 text-[12px]'
      : size === 'lg'
        ? 'px-6 py-3 text-[13.5px]'
        : 'px-4 py-2 text-[12.5px]';

  const variantClass =
    variant === 'primary'
      ? 'btn-sweep btn-sweep-primary bg-ink text-bg border border-ink hover:border-[#DCDCDC]'
      : variant === 'secondary'
        ? 'btn-sweep btn-sweep-secondary bg-transparent text-ink border border-border-strong'
        : 'bg-transparent text-ink-muted border border-transparent hover:text-ink hover:bg-hover';

  return (
    <button
      type={type}
      className={`group inline-flex items-center justify-center gap-2 rounded-[2px] font-medium tracking-[-0.01em] transition-[transform,color,border-color,background-color] duration-200 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap ${sizeClass} ${variantClass} ${className}`}
      {...props}
    >
      <span>{children}</span>
      {arrow && (
        <ArrowRight
          className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
          aria-hidden="true"
        />
      )}
    </button>
  );
}

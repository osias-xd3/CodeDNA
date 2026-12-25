import { useEffect, useState } from 'react';
import { tweenNumber } from '../motion/anime.js';

const TONES = {
  default: 'text-ink',
  ok: 'text-ok',
  warn: 'text-warn',
  err: 'text-err',
  muted: 'text-ink-muted',
};

function AnimatedDeltaValue({ numericValue, digits = 0 }) {
  const [display, setDisplay] = useState(numericValue);

  useEffect(() => {
    const anim = tweenNumber(null, 0, numericValue, (v) => setDisplay(v), 460);
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, [numericValue]);

  const rawRounded = digits > 0 ? display.toFixed(digits) : String(Math.round(display));
  const rounded = Number(rawRounded) === 0 ? (digits > 0 ? (0).toFixed(digits) : '0') : rawRounded;
  const prefix = numericValue > 0 && Number(rounded) > 0 ? '+' : '';
  return `${prefix}${rounded}`;
}

export default function MetricDisplay({ items, className = '' }) {
  return (
    <dl
      className={`grid grid-cols-2 divide-x divide-y divide-border border-b border-border sm:grid-cols-3 lg:flex lg:divide-y-0 lg:divide-x ${className}`}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="flex-1 min-w-0 px-4 py-3"
          title={item.hint || undefined}
        >
          <dt className="text-[11px] text-ink-dim truncate">{item.label}</dt>
          <dd
            className={`mt-1 font-mono text-[15px] font-medium tabular-nums truncate ${
              TONES[item.tone] || TONES.default
            }`}
          >
            {typeof item.animateNumber === 'number' && Number.isFinite(item.animateNumber) ? (
              <AnimatedDeltaValue
                numericValue={item.animateNumber}
                digits={item.digits ?? 0}
              />
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

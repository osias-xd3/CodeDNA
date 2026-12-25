import { useEffect, useRef } from 'react';
import { animateEntrance } from '../motion/anime.js';

export default function PageTransition({ routeKey, children, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const anim = animateEntrance(ref.current, { distance: 8, duration: 280 });
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, [routeKey]);

  return (
    <div ref={ref} className={`flex flex-1 flex-col ${className}`}>
      {children}
    </div>
  );
}

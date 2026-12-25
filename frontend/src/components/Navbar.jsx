import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { animateEntrance } from '../motion/anime.js';
import AnimatedButton from './AnimatedButton.jsx';
import StatusIndicator from './StatusIndicator.jsx';

const LINKS = [
  { path: '/', label: 'Home' },
  { path: '/analyzer', label: 'Analyzer' },
  { path: '/compare', label: 'Compare' },
  { path: '/model-lab', label: 'Model Lab' },
];

export default function Navbar({ currentPath, onNavigate, health, onCheckHealth }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef(null);
  const isHome = currentPath === '/';

  useEffect(() => {
    const anim = animateEntrance(headerRef.current, { distance: -6, duration: 520 });
    return () => {
      if (anim && typeof anim.pause === 'function') anim.pause();
    };
  }, []);

  const handleLink = (path) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const healthTone =
    health.status === 'online' ? 'ok' : health.status === 'offline' ? 'err' : 'neutral';
  const healthLabel =
    health.status === 'online'
      ? 'API online'
      : health.status === 'offline'
        ? 'API offline'
        : 'Checking';

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-40 border-b transition-colors ${
        isHome
          ? 'border-border/60 bg-bg/75 backdrop-blur-md'
          : 'border-border bg-surface/95 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-5 lg:px-8">
        {/* Original CodeDNA wordmark */}
        <button
          type="button"
          onClick={() => handleLink('/')}
          className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
        >
          <span className="text-[14.5px] font-semibold tracking-[-0.03em] text-ink">
            Code<span className="font-serif italic font-normal text-[18px] tracking-normal ml-[1px]">DNA</span>
          </span>
        </button>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {LINKS.map(({ path, label }) => {
            const active = currentPath === path;
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleLink(path)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-[12.5px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[17px] h-px bg-ink"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right actions */}
        <div className="hidden md:flex items-center gap-5 shrink-0">
          <button
            type="button"
            onClick={onCheckHealth}
            title="Check GET /api/health"
            className="cursor-pointer"
          >
            <StatusIndicator tone={healthTone} label={healthLabel} />
          </button>
          <AnimatedButton
            size="sm"
            variant={currentPath === '/analyzer' ? 'secondary' : 'primary'}
            arrow
            onClick={() => handleLink('/analyzer')}
          >
            Open Analyzer
          </AnimatedButton>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex md:hidden items-center justify-center p-1.5 text-ink-muted hover:text-ink cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-border bg-bg md:hidden">
          <nav aria-label="Mobile primary" className="flex flex-col px-5 py-3 divide-y divide-border">
            {LINKS.map(({ path, label }) => {
              const active = currentPath === path;
              return (
                <button
                  key={path}
                  type="button"
                  onClick={() => handleLink(path)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-3 text-left text-[13.5px] font-medium cursor-pointer ${
                    active ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {label}
                </button>
              );
            })}
            <div className="flex items-center justify-between pt-4 pb-1">
              <button type="button" onClick={onCheckHealth} className="cursor-pointer">
                <StatusIndicator tone={healthTone} label={healthLabel} />
              </button>
              <AnimatedButton size="sm" arrow onClick={() => handleLink('/analyzer')}>
                Open Analyzer
              </AnimatedButton>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

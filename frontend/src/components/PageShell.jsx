import Navbar from './Navbar.jsx';

export default function PageShell({
  currentPath,
  onNavigate,
  health,
  onCheckHealth,
  children,
}) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <Navbar
        currentPath={currentPath}
        onNavigate={onNavigate}
        health={health}
        onCheckHealth={onCheckHealth}
      />

      <main className="flex flex-1 flex-col">{children}</main>

      <footer className="border-t border-border bg-bg">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-5 py-3 font-mono text-[11px] text-ink-dim lg:px-8">
          <span>CodeDNA · AST, Radon &amp; isolated Ruff · Heuristic scores are not ML confidence</span>
          <span>
            {health.stage ? `api:${health.stage}` : 'api:unknown'} · offline study: ml/artifacts/ ·
            live_validated: false
          </span>
        </div>
      </footer>
    </div>
  );
}

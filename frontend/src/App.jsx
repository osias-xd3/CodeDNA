import { useCallback, useEffect, useState } from 'react';
import { Activity, Code2, Dna, FlaskConical, GitCompareArrows } from 'lucide-react';
import { checkHealth } from './api/client.js';
import AnalyzerPage from './pages/AnalyzerPage.jsx';
import ComparePage from './pages/ComparePage.jsx';
import ModelLabPage from './pages/ModelLabPage.jsx';

const NAV_ITEMS = [
  { id: 'analyzer', label: 'Analyzer', icon: Code2 },
  { id: 'compare', label: 'Compare', icon: GitCompareArrows },
  { id: 'model-lab', label: 'Model Lab', icon: FlaskConical },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('analyzer');
  const [health, setHealth] = useState({ status: 'checking', stage: null });

  const pollHealth = useCallback(async (signal) => {
    try {
      const data = await checkHealth(signal);
      setHealth({ status: data?.status === 'ok' ? 'online' : 'degraded', stage: data?.stage });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setHealth({ status: 'offline', stage: null });
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    pollHealth(controller.signal);
    const id = setInterval(() => pollHealth(), 30000);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, [pollHealth]);

  const badgeTone =
    health.status === 'online'
      ? 'border-success/35 bg-success-dim/60 text-success'
      : health.status === 'offline'
        ? 'border-critical/40 bg-critical-dim/60 text-critical'
        : 'border-border bg-surface-inset text-ink-muted';

  const dotColor =
    health.status === 'online'
      ? 'bg-success'
      : health.status === 'offline'
        ? 'bg-critical'
        : 'bg-ink-dim';

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Persistent Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('analyzer')}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-accent/40 bg-accent-dim text-accent">
                <Dna className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <span className="block text-sm font-semibold tracking-tight text-ink">
                  CodeDNA
                </span>
                <span className="hidden sm:block text-[11px] text-ink-dim">
                  Python Code Health Workbench
                </span>
              </div>
            </button>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-accent/50 bg-accent-dim text-accent'
                        : 'border-transparent text-ink-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => pollHealth()}
            title="Click to check GET /api/health"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors cursor-pointer ${badgeTone}`}
          >
            <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
            <Activity className="h-3 w-3" aria-hidden="true" />
            <span>
              API {health.status === 'online' ? 'Connected' : health.status === 'offline' ? 'Offline' : 'Checking…'}
            </span>
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile primary"
          className="flex md:hidden border-t border-border px-2 py-1.5 gap-1 overflow-x-auto"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-accent/50 bg-accent-dim text-accent'
                    : 'border-transparent text-ink-muted hover:bg-surface hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
        <div className={activeTab === 'analyzer' ? 'block' : 'hidden'}>
          <AnalyzerPage onOpenModelLab={() => setActiveTab('model-lab')} />
        </div>
        <div className={activeTab === 'compare' ? 'block' : 'hidden'}>
          <ComparePage />
        </div>
        {activeTab === 'model-lab' && <ModelLabPage />}
      </main>

      {/* Compact status footer */}
      <footer className="border-t border-border bg-canvas">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-3 text-[11px] text-ink-dim sm:px-6">
          <span>
            CodeDNA · Static checks via Python AST, Radon &amp; isolated Ruff · Heuristic scores are
            not ML confidence
          </span>
          <span className="font-mono">
            {health.stage ? `api:${health.stage}` : 'api:unknown'} · offline ml artifacts:
            ml/artifacts/
          </span>
        </div>
      </footer>
    </div>
  );
}

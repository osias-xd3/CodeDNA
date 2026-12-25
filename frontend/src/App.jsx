import { useCallback, useEffect, useState } from 'react';
import { checkHealth } from './api/client.js';
import PageShell from './components/PageShell.jsx';
import PageTransition from './components/PageTransition.jsx';
import AnalyzerPage from './pages/AnalyzerPage.jsx';
import ComparePage from './pages/ComparePage.jsx';
import HomePage from './pages/HomePage.jsx';
import ModelLabPage from './pages/ModelLabPage.jsx';

const VALID_PATHS = new Set(['/', '/analyzer', '/compare', '/model-lab']);

function readCurrentPath() {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.pathname.replace(/\/+$/, '') || '/';
  return VALID_PATHS.has(raw) ? raw : '/';
}

export default function App() {
  const [currentPath, setCurrentPath] = useState(readCurrentPath);
  const [health, setHealth] = useState({ status: 'checking', stage: null });

  const navigate = useCallback((path) => {
    const target = VALID_PATHS.has(path) ? path : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setCurrentPath(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setCurrentPath(readCurrentPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  return (
    <PageShell
      currentPath={currentPath}
      onNavigate={navigate}
      health={health}
      onCheckHealth={() => pollHealth()}
    >
      <div className={currentPath === '/' ? 'flex flex-1 flex-col' : 'hidden'}>
        {currentPath === '/' && <HomePage onNavigate={navigate} />}
      </div>

      <div className={currentPath === '/analyzer' ? 'flex flex-1 flex-col' : 'hidden'}>
        <PageTransition routeKey={currentPath === '/analyzer' ? 'analyzer-on' : 'analyzer-off'}>
          <AnalyzerPage onOpenModelLab={() => navigate('/model-lab')} />
        </PageTransition>
      </div>

      <div className={currentPath === '/compare' ? 'flex flex-1 flex-col' : 'hidden'}>
        <PageTransition routeKey={currentPath === '/compare' ? 'compare-on' : 'compare-off'}>
          <ComparePage />
        </PageTransition>
      </div>

      <div className={currentPath === '/model-lab' ? 'flex flex-1 flex-col' : 'hidden'}>
        <PageTransition routeKey={currentPath === '/model-lab' ? 'modellab-on' : 'modellab-off'}>
          <ModelLabPage isActive={currentPath === '/model-lab'} />
        </PageTransition>
      </div>
    </PageShell>
  );
}

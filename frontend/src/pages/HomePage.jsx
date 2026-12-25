import { useEffect, useRef, useState } from 'react';
import { fetchEvaluation } from '../api/client.js';
import AnimatedButton from '../components/AnimatedButton.jsx';
import HeroRibbons from '../components/HeroRibbons.jsx';
import SectionReveal from '../components/SectionReveal.jsx';
import { runHeroEntrance } from '../motion/anime.js';
import { formatMetric } from '../utils/format.js';

export default function HomePage({ onNavigate }) {
  const heroRef = useRef(null);
  const [evalSummary, setEvalSummary] = useState(null);

  useEffect(() => runHeroEntrance(heroRef.current), []);

  useEffect(() => {
    const controller = new AbortController();
    fetchEvaluation(controller.signal)
      .then((payload) => {
        if (payload?.available) setEvalSummary(payload);
      })
      .catch(() => {
        // Offline / API unavailable — never fabricate metrics
      });
    return () => controller.abort();
  }, []);

  const dtTest = evalSummary?.test?.decision_tree;
  const dtCv = evalSummary?.cv?.decision_tree?.mean;
  const loc50Test = evalSummary?.test?.loc_50;

  return (
    <div className="flex flex-col bg-bg text-ink">
      {/* 1. Cinematic Hero */}
      <section
        ref={heroRef}
        className="relative flex min-h-[calc(100svh-56px)] flex-col justify-between overflow-hidden border-b border-border"
      >
        <div data-hero="art" className="absolute inset-0">
          <HeroRibbons />
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-end px-5 pb-14 pt-28 lg:px-8 lg:pb-20">
          <div className="max-w-[820px]">
            <h1 className="text-[clamp(2.85rem,7.2vw,6.25rem)] font-medium leading-[0.96] tracking-[-0.04em] text-ink">
              <span className="block overflow-hidden pb-1">
                <span data-hero="line" className="block">
                  See what your code
                </span>
              </span>
              <span className="block overflow-hidden pb-2">
                <span data-hero="line" className="block">
                  is{' '}
                  <span className="font-serif italic font-normal tracking-[-0.01em] text-[1.09em]">
                    hiding.
                  </span>
                </span>
              </span>
            </h1>

            <p
              data-hero="copy"
              className="mt-7 max-w-[520px] text-[15.5px] leading-[1.6] text-ink-muted sm:text-[17px]"
            >
              Inspect Python code, uncover complexity and discover opportunities for better
              software.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <div data-hero="cta">
                <AnimatedButton size="lg" variant="primary" arrow onClick={() => onNavigate('/analyzer')}>
                  Open Analyzer
                </AnimatedButton>
              </div>
              <div data-hero="cta">
                <AnimatedButton size="lg" variant="secondary" onClick={() => onNavigate('/model-lab')}>
                  Explore Model Lab
                </AnimatedButton>
              </div>
            </div>
          </div>
        </div>

        <div
          data-hero="meta"
          className="relative z-10 border-t border-border/60 bg-bg/45"
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-3 font-mono text-[11px] text-ink-dim lg:px-8">
            <span>↓ Scroll to explore</span>
            <span>Local workbench · live ML unvalidated</span>
          </div>
        </div>
      </section>

      {/* 2. Section 01: Asymmetric left editorial / right live findings list */}
      <SectionReveal className="border-b border-border bg-bg">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-5 py-20 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-8 lg:py-28">
          <div className="lg:col-span-5 space-y-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-dim">
              01 · Inspection
            </p>
            <h2 className="text-[clamp(1.9rem,3.4vw,2.75rem)] font-medium leading-[1.06] tracking-[-0.03em] text-ink">
              Python static analysis,{' '}
              <span className="font-serif italic font-normal">without execution.</span>
            </h2>
            <p className="text-[14.5px] leading-[1.65] text-ink-muted">
              Paste source or upload a <span className="font-mono text-ink text-[13px]">.py</span>{' '}
              file. CodeDNA inspects syntax, reachability, complexity, and lint rules strictly as
              text — returning line-exact findings and a deterministic{' '}
              <span className="font-mono text-ink text-[13px]">static-v1</span> score.
            </p>
            <div className="pt-2">
              <AnimatedButton variant="secondary" arrow onClick={() => onNavigate('/analyzer')}>
                Launch inspection
              </AnimatedButton>
            </div>
          </div>

          <div className="lg:col-span-7 border-t border-b border-border lg:border lg:border-border bg-surface/40">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5 font-mono text-[11px] text-ink-dim">
              <span>redundant.py</span>
              <span className="text-ink tabular-nums">70 / 100</span>
            </div>
            <div className="divide-y divide-border font-mono text-[12px]">
              {[
                { rule: 'F401', line: 'L1:8', sev: 'LOW', desc: '`math` imported but unused', tone: 'text-ink-dim' },
                { rule: 'F841', line: 'L5:5', sev: 'LOW', desc: 'Local variable `unused_label` assigned but never used', tone: 'text-ink-dim' },
                { rule: 'SIM103', line: 'L6:5', sev: 'LOW', desc: 'Return the condition directly', tone: 'text-ink-dim' },
                { rule: 'C419', line: 'L6:12', sev: 'LOW', desc: 'Unnecessary list comprehension inside `any()`', tone: 'text-ink-dim' },
                { rule: 'DNA001', line: 'L14:5', sev: 'MED', desc: 'Unreachable statement after `raise`', tone: 'text-warn' },
              ].map((item) => (
                <div
                  key={item.rule}
                  className="grid grid-cols-[64px_54px_1fr] items-baseline gap-3 px-4 py-3 sm:grid-cols-[72px_48px_56px_1fr]"
                >
                  <span className="text-ink">{item.rule}</span>
                  <span className={`hidden sm:inline text-[10.5px] ${item.tone}`}>{item.sev}</span>
                  <span className="text-ink-dim tabular-nums">{item.line}</span>
                  <span className="font-sans text-[12.5px] text-ink-muted truncate">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </SectionReveal>

      {/* 3. Section 02: Full-width horizontal statement + hairline delta ledger (breaks repetition) */}
      <SectionReveal className="border-b border-border bg-surface/35">
        <div className="mx-auto max-w-[1440px] px-5 py-20 lg:px-8 lg:py-28 space-y-12">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[600px] space-y-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-dim">
                02 · Comparison
              </p>
              <h2 className="text-[clamp(1.9rem,3.4vw,2.75rem)] font-medium leading-[1.06] tracking-[-0.03em] text-ink">
                Measure every{' '}
                <span className="font-serif italic font-normal">refactor.</span>
              </h2>
              <p className="text-[14.5px] leading-[1.65] text-ink-muted">
                Compare original and revised modules side by side with signed metric deltas,
                rule-level resolutions, and qualified-name function matching.
              </p>
            </div>
            <div className="shrink-0">
              <AnimatedButton variant="secondary" arrow onClick={() => onNavigate('/compare')}>
                Open Compare
              </AnimatedButton>
            </div>
          </div>

          <div className="border-t border-b border-border">
            <div className="flex items-center justify-between border-b border-border py-2.5 font-mono text-[11px] text-ink-dim">
              <span>complex.py → complex_refactored.py</span>
              <span>Static delta (behavioral equivalence requires tests)</span>
            </div>
            <dl className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-4 sm:divide-y-0">
              {[
                { label: 'Health score', val: '80 → 100', delta: '+20', tone: 'text-ok' },
                { label: 'stock_price CC', val: '11 → 3', delta: '−8', tone: 'text-ok' },
                { label: 'High findings', val: '1 → 0', delta: '−1', tone: 'text-ok' },
                { label: 'Helpers added', val: '0 → 2', delta: '+2', tone: 'text-ink' },
              ].map((m) => (
                <div key={m.label} className="px-4 py-6 sm:px-6 first:pl-0">
                  <dt className="text-[11.5px] text-ink-dim">{m.label}</dt>
                  <dd className="mt-2 font-mono text-[13px] text-ink-muted tabular-nums">
                    {m.val}
                  </dd>
                  <dd className={`mt-1.5 font-mono text-[26px] font-medium leading-none tracking-[-0.02em] tabular-nums ${m.tone}`}>
                    {m.delta}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </SectionReveal>

      {/* 4. Section 03: Left real metrics ledger / right editorial statement */}
      <SectionReveal className="bg-bg">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-10 px-5 py-20 lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-8 lg:py-28">
          <div className="order-2 lg:order-1 lg:col-span-6 border border-border bg-surface/40">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5 font-mono text-[11px] text-ink-dim">
              <span>ml/artifacts/ · offline_table_only</span>
              <span>live_validated: false</span>
            </div>

            {evalSummary && dtTest ? (
              <dl className="divide-y divide-border text-[13px]">
                <div className="flex items-baseline justify-between px-4 py-3.5">
                  <dt className="text-ink-dim">Selected model (CV)</dt>
                  <dd className="font-medium text-ink">Decision Tree (max_depth=6)</dd>
                </div>
                <div className="flex items-baseline justify-between px-4 py-3.5">
                  <dt className="text-ink-dim">5-fold CV mean F1</dt>
                  <dd className="font-mono text-[16px] font-medium tabular-nums text-ink">
                    {formatMetric(dtCv?.f1)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between px-4 py-3.5">
                  <dt className="text-ink-dim">Held-out test F1 (n={evalSummary.dataset?.test_size})</dt>
                  <dd className="font-mono text-[16px] font-medium tabular-nums text-ink">
                    {formatMetric(dtTest.f1)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between px-4 py-3.5">
                  <dt className="text-ink-dim">LOC ≥ 50 baseline F1</dt>
                  <dd className="font-mono text-[16px] tabular-nums text-ink-muted">
                    {formatMetric(loc50Test?.f1)}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="px-5 py-10 text-[13px] text-ink-muted">
                Start the FastAPI backend to load verified metrics from{' '}
                <code className="font-mono text-ink">ml/artifacts/</code>.
              </div>
            )}

            <div className="border-t border-border px-4 py-2.5 font-mono text-[11px] text-ink-dim">
              Zenodo 10.5281/zenodo.7512516 · 894 published rows · 816 unique
            </div>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6 space-y-5 lg:pl-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-dim">
              03 · Research &amp; Prediction Lab
            </p>
            <h2 className="text-[clamp(1.9rem,3.4vw,2.75rem)] font-medium leading-[1.06] tracking-[-0.03em] text-ink">
              Offline evidence,{' '}
              <span className="font-serif italic font-normal">honestly scoped.</span>
            </h2>
            <p className="text-[14.5px] leading-[1.65] text-ink-muted">
              Inspect the reproducible Long Method study, compare trained classifiers against
              baselines, and run the fitted Decision Tree interactively on sealed holdout metric
              vectors. Live source ML remains disabled until extraction parity is verified.
            </p>
            <div className="pt-2">
              <AnimatedButton variant="primary" arrow onClick={() => onNavigate('/model-lab')}>
                Open Model Lab
              </AnimatedButton>
            </div>
          </div>
        </div>
      </SectionReveal>
    </div>
  );
}

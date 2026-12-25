import { useEffect, useMemo, useRef } from 'react';
import { INPUT_BYTE_LIMIT, INPUT_LINE_LIMIT } from '../api/client.js';
import { formatBytes, physicalLineCount, utf8ByteLength } from '../utils/format.js';

const SEVERITY_PRIORITY = { high: 3, medium: 2, low: 1 };

function buildLineSeverityMap(findings) {
  const map = new Map();
  if (!Array.isArray(findings)) return map;
  for (const item of findings) {
    const start = Math.max(1, Number(item.start_line || 1));
    const end = Math.max(start, Number(item.end_line || start));
    const sev = item.severity || 'low';
    for (let line = start; line <= end; line += 1) {
      const current = map.get(line);
      if (!current || (SEVERITY_PRIORITY[sev] || 0) > (SEVERITY_PRIORITY[current] || 0)) {
        map.set(line, sev);
      }
    }
  }
  return map;
}

const LINE_BG = {
  high: 'bg-err/[0.11]',
  medium: 'bg-warn/[0.09]',
  low: 'bg-ink/[0.05]',
};

const GUTTER_ACCENT = {
  high: 'text-err border-r border-err',
  medium: 'text-warn border-r border-warn',
  low: 'text-ink-muted border-r border-ink-muted',
};

export default function CodeEditor({
  id,
  label,
  value,
  onChange,
  onSubmitShortcut,
  findings = [],
  highlightedLine = null,
  filename = null,
  headerActions = null,
  headerError = null,
  placeholder = '# Paste Python source code or upload a .py file…',
  heightClass = 'h-[460px]',
  readOnly = false,
}) {
  const textareaRef = useRef(null);
  const gutterRef = useRef(null);
  const overlayRef = useRef(null);

  const lines = useMemo(() => {
    const split = (value || '').split('\n');
    return split.length > 0 ? split : [''];
  }, [value]);

  const severityByLine = useMemo(() => buildLineSeverityMap(findings), [findings]);
  const byteCount = useMemo(() => utf8ByteLength(value), [value]);
  const lineCount = useMemo(() => physicalLineCount(value), [value]);
  const overBytes = byteCount > INPUT_BYTE_LIMIT;
  const overLines = lineCount > INPUT_LINE_LIMIT;

  const handleScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
    if (overlayRef.current) {
      overlayRef.current.scrollTop = ta.scrollTop;
      overlayRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  useEffect(() => {
    if (!highlightedLine || !textareaRef.current) return;
    const lineHeight = 22;
    const targetTop = Math.max(0, (highlightedLine - 1) * lineHeight - 100);
    textareaRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [highlightedLine]);

  const handleKeyDown = (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && onSubmitShortcut) {
      event.preventDefault();
      onSubmitShortcut();
      return;
    }
    if (event.key === 'Tab' && !readOnly) {
      event.preventDefault();
      const ta = event.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = `${value.slice(0, start)}    ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      });
    }
  };

  return (
    <div className="flex flex-col bg-bg">
      <div className="flex h-10 items-center justify-between gap-2 border-b border-border bg-surface px-4">
        <label htmlFor={id} className="flex items-center gap-2.5 text-[12px] min-w-0">
          <span className="font-medium text-ink truncate">{label}</span>
          {filename && (
            <span className="font-mono text-[11px] text-ink-dim truncate max-w-[200px]">
              {filename}
            </span>
          )}
        </label>
        <div className="flex items-center gap-3 shrink-0">
          {headerActions}
          <span className="hidden sm:inline font-mono text-[11px] text-ink-dim">UTF-8</span>
        </div>
      </div>

      {headerError && (
        <div className="border-b border-border bg-err/[0.08] px-4 py-1.5 font-mono text-[11px] text-err">
          {headerError}
        </div>
      )}

      <div className={`relative flex w-full overflow-hidden ${heightClass}`}>
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-border bg-surface/50 py-3 font-mono text-[11.5px] leading-[22px] text-right tabular-nums text-ink-dim"
        >
          {lines.map((_, idx) => {
            const lineNo = idx + 1;
            const sev = severityByLine.get(lineNo);
            const isTarget = highlightedLine === lineNo;
            return (
              <div
                key={lineNo}
                className={`px-2 ${
                  isTarget
                    ? 'bg-ink/15 text-ink font-medium border-r border-ink'
                    : sev
                      ? GUTTER_ACCENT[sev]
                      : ''
                }`}
              >
                {lineNo}
              </div>
            );
          })}
        </div>

        <div className="relative flex-1 overflow-hidden">
          <div
            ref={overlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-3 font-mono text-[13px] leading-[22px] whitespace-pre"
          >
            {lines.map((lineText, idx) => {
              const lineNo = idx + 1;
              const sev = severityByLine.get(lineNo);
              const isTarget = highlightedLine === lineNo;
              return (
                <div
                  key={lineNo}
                  className={`h-[22px] min-w-full w-max px-4 ${
                    isTarget ? 'bg-ink/[0.11]' : sev ? LINE_BG[sev] : ''
                  }`}
                >
                  <span className="invisible">{lineText || ' '}</span>
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            id={id}
            value={value}
            readOnly={readOnly}
            onChange={(e) => onChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            placeholder={placeholder}
            className="relative z-10 h-full w-full resize-none overflow-auto bg-transparent px-4 py-3 font-mono text-[13px] leading-[22px] text-ink placeholder:text-ink-dim focus:outline-none focus-visible:outline-none whitespace-pre"
          />
        </div>
      </div>

      <div className="flex h-7 items-center justify-between gap-2 border-t border-border bg-surface px-4 font-mono text-[11px] tabular-nums text-ink-dim">
        <div className="flex items-center gap-3">
          <span className={overLines ? 'text-err' : ''}>
            {lineCount.toLocaleString()} / {INPUT_LINE_LIMIT.toLocaleString()} ln
          </span>
          <span className={overBytes ? 'text-err' : ''}>
            {formatBytes(byteCount)} / 100 KiB
          </span>
        </div>
        {onSubmitShortcut && <span className="hidden sm:inline">Ctrl/⌘ + Enter</span>}
      </div>
    </div>
  );
}

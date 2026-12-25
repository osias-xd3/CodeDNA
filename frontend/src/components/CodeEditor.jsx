import { useEffect, useMemo, useRef } from 'react';
import { FileCode2 } from 'lucide-react';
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
  high: 'bg-critical/14',
  medium: 'bg-warning/12',
  low: 'bg-accent/10',
};

const GUTTER_ACCENT = {
  high: 'text-critical border-r-2 border-critical',
  medium: 'text-warning border-r-2 border-warning',
  low: 'text-accent border-r-2 border-accent',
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
  placeholder = '# Paste Python source code or upload a .py file…',
  heightClass = 'h-[430px]',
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
    const lineHeight = 22.4; // 14px * 1.6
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
    <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface-inset focus-within:border-accent/70 transition-colors">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2">
        <label
          htmlFor={id}
          className="flex items-center gap-2 text-xs font-medium text-ink-muted truncate"
        >
          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          <span className="truncate">{label}</span>
          {filename && (
            <span className="rounded bg-surface-raised border border-border px-1.5 py-0.5 font-mono text-[11px] text-ink truncate max-w-[200px]">
              {filename}
            </span>
          )}
        </label>
        <span className="hidden sm:inline font-mono text-[11px] text-ink-dim">
          Python · UTF-8
        </span>
      </div>

      <div className={`relative flex w-full overflow-hidden ${heightClass}`}>
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-border bg-surface/60 py-3 font-mono text-[12px] leading-[22.4px] text-right tabular-nums text-ink-dim"
        >
          {lines.map((_, idx) => {
            const lineNo = idx + 1;
            const sev = severityByLine.get(lineNo);
            const isTarget = highlightedLine === lineNo;
            return (
              <div
                key={lineNo}
                className={`px-2 transition-colors ${
                  isTarget
                    ? 'bg-accent/20 text-accent font-semibold border-r-2 border-accent'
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

        {/* Highlight overlay + native accessible textarea */}
        <div className="relative flex-1 overflow-hidden">
          <div
            ref={overlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-3 font-mono text-[14px] leading-[22.4px] whitespace-pre"
          >
            {lines.map((_, idx) => {
              const lineNo = idx + 1;
              const sev = severityByLine.get(lineNo);
              const isTarget = highlightedLine === lineNo;
              return (
                <div
                  key={lineNo}
                  className={`h-[22.4px] w-full ${
                    isTarget
                      ? 'bg-accent/18 ring-1 ring-inset ring-accent/40'
                      : sev
                        ? LINE_BG[sev]
                        : ''
                  }`}
                />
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
            className="relative z-10 h-full w-full resize-none overflow-auto bg-transparent px-4 py-3 font-mono text-[14px] leading-[22.4px] text-ink placeholder:text-ink-dim/70 focus:outline-none whitespace-pre"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-3 py-1.5 font-mono text-[11px] tabular-nums">
        <div className="flex items-center gap-3 text-ink-dim">
          <span className={overLines ? 'text-critical font-medium' : ''}>
            {lineCount.toLocaleString()} / {INPUT_LINE_LIMIT.toLocaleString()} lines
          </span>
          <span className={overBytes ? 'text-critical font-medium' : ''}>
            {formatBytes(byteCount)} / 100 KiB
          </span>
        </div>
        {onSubmitShortcut && (
          <span className="hidden sm:inline text-ink-dim">Ctrl/⌘ + Enter to run</span>
        )}
      </div>
    </div>
  );
}

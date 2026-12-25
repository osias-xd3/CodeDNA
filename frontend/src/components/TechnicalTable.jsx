export default function TechnicalTable({ headers, children, className = '' }) {
  return (
    <div className={`overflow-x-auto border border-border bg-bg ${className}`}>
      <table className="w-full text-left text-[12.5px]">
        <thead className="border-b border-border bg-surface text-[11px] font-normal uppercase tracking-[0.06em] text-ink-dim">
          <tr>
            {headers.map((header) => (
              <th
                key={header.label}
                className={`py-2.5 font-medium ${header.align === 'right' ? 'text-right' : ''} ${
                  header.className || 'px-4'
                }`}
              >
                {header.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border font-mono tabular-nums">{children}</tbody>
      </table>
    </div>
  );
}

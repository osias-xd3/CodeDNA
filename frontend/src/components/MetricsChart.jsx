import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function MetricsChart({ data, baselineF1 = null, isActive = true }) {
  if (!isActive || !data || data.length === 0) {
    return <div className="h-[260px] w-full" aria-hidden="true" />;
  }

  return (
    <div className="space-y-3">
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 14, right: 24, left: 8, bottom: 8 }}
            barGap={3}
          >
            <CartesianGrid strokeDasharray="2 4" stroke="#222222" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 1]}
              ticks={[0, 0.25, 0.5, 0.75, 1]}
              tick={{ fill: '#828282', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              axisLine={{ stroke: '#292929' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={122}
              tick={{ fill: '#F5F5F5', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              contentStyle={{
                backgroundColor: '#111111',
                border: '1px solid #3E3E3E',
                borderRadius: '2px',
                fontSize: '12px',
                fontFamily: 'JetBrains Mono',
                color: '#F5F5F5',
              }}
              formatter={(value, name) => [Number(value).toFixed(4), name]}
            />
            {typeof baselineF1 === 'number' && baselineF1 > 0 && (
              <ReferenceLine
                x={baselineF1}
                stroke="#909090"
                strokeDasharray="3 3"
                strokeWidth={1}
                label={{
                  value: `loc_50 F1 (${baselineF1.toFixed(3)})`,
                  position: 'top',
                  fill: '#909090',
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono',
                }}
              />
            )}
            <Bar dataKey="F1" fill="#F5F5F5" barSize={10} radius={[0, 1, 1, 0]} />
            <Bar dataKey="MCC" fill="#5A5A5A" barSize={10} radius={[0, 1, 1, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center gap-5 px-2 text-[11.5px] text-ink-dim">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 bg-ink" aria-hidden="true" />
          F1 (primary ranking metric)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 bg-[#5A5A5A]" aria-hidden="true" />
          MCC (tie-breaker)
        </span>
        {typeof baselineF1 === 'number' && baselineF1 > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-3 border-t border-dashed border-ink-muted" aria-hidden="true" />
            LOC ≥ 50 baseline F1
          </span>
        )}
      </div>
    </div>
  );
}

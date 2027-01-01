import type { ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { cn } from '@/lib/cn';
import { money, moneyCompact, num } from '@/lib/format';
import type { SeriesPoint } from './types';

/**
 * Chart palette (validated for colour-vision deficiency on white): emerald = brand / sales,
 * blue = platform earnings / orders placed, orange = third category.
 */
export const CHART = {
  emerald: '#059669',
  blue: '#2a78d6',
  orange: '#eb6834',
  grid: '#eef2f5',
  axis: '#94a3b8',
  cursor: '#cbd5e1',
};

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
}

export type ChartFormat = 'money' | 'count';
const fmtValue = (f: ChartFormat, v: number) => (f === 'money' ? money(v) : num(v));
const fmtAxis = (f: ChartFormat, v: number) => (f === 'money' ? moneyCompact(v) : num(v));

/**
 * Turns the API's daily series into chart rows. Labels are derived from the requested start day + index, because the
 * server's own `date` strings are UTC-formatted local midnights (a day early for servers east of UTC).
 */
export function seriesRows(series: SeriesPoint[], startDay: string) {
  const start = dayjs(startDay).startOf('day');
  return series.map((p, i) => {
    const d = start.add(i, 'day');
    return { ...p, label: d.format('MMM D'), full: d.format('ddd, MMM D, YYYY') };
  });
}

export function ChartLegend({ series, className }: { series: ChartSeries[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600', className)}>
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

interface TooltipEntry {
  dataKey?: unknown;
  value?: unknown;
  payload?: unknown;
}

function TooltipCard({ active, payload, series, format }: { active?: boolean; payload?: ReadonlyArray<TooltipEntry>; series: ChartSeries[]; format: ChartFormat }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as { full?: string; label?: string } | undefined;
  return (
    <div className="min-w-[170px] rounded-xl border border-line bg-white px-3 py-2.5 text-xs shadow-lift">
      <p className="mb-1.5 font-semibold text-ink">{row?.full || row?.label}</p>
      {series.map((s) => {
        const entry = payload.find((p) => p.dataKey === s.key);
        if (!entry) return null;
        return (
          <div key={s.key} className="flex items-center justify-between gap-4 py-0.5">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="font-semibold tabular-nums text-ink">{fmtValue(format, Number(entry.value) || 0)}</span>
          </div>
        );
      })}
    </div>
  );
}

const axisTick = { fontSize: 11, fill: CHART.axis };

/** Area chart over time (2px lines, 10% washes, hairline grid, crosshair tooltip). */
export function TrendChart({
  data,
  series,
  format = 'money',
  height = 280,
}: {
  data: Array<Record<string, unknown>>;
  series: ChartSeries[];
  format?: ChartFormat;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} minTickGap={28} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={format === 'money' ? 64 : 40}
            tick={axisTick}
            allowDecimals={false}
            tickFormatter={(v) => fmtAxis(format, Number(v))}
          />
          <Tooltip
            cursor={{ stroke: CHART.cursor, strokeWidth: 1 }}
            content={(p) => <TooltipCard active={p.active} payload={p.payload as ReadonlyArray<TooltipEntry>} series={series} format={format} />}
          />
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill={s.color}
              fillOpacity={0.1}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff', fill: s.color }}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Grouped columns over time (≤24px bars, 4px rounded tops, 2px gap between neighbours). */
export function ColumnsChart({
  data,
  series,
  format = 'count',
  height = 280,
}: {
  data: Array<Record<string, unknown>>;
  series: ChartSeries[];
  format?: ChartFormat;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} minTickGap={28} tickMargin={8} />
          <YAxis tickLine={false} axisLine={false} width={40} tick={axisTick} allowDecimals={false} tickFormatter={(v) => fmtAxis(format, Number(v))} />
          <Tooltip
            cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
            content={(p) => <TooltipCard active={p.active} payload={p.payload as ReadonlyArray<TooltipEntry>} series={series} format={format} />}
          />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked list with thin share meters — for "by module" / "by payment method" breakdowns. */
export function ShareList({
  rows,
  format = 'money',
  empty,
}: {
  rows: Array<{ key: string | number; label: ReactNode; color: string; value: number; sub?: ReactNode }>;
  format?: ChartFormat;
  empty?: ReactNode;
}) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (!rows.length || total <= 0) return <>{empty ?? <p className="py-6 text-center text-sm text-muted">No data for this period</p>}</>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const pct = total > 0 ? (r.value / total) * 100 : 0;
        return (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="truncate">{r.label}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-ink">
                {fmtValue(format, r.value)} <span className="ml-1 text-xs font-medium text-muted">{Math.round(pct)}%</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${Math.max(pct, r.value > 0 ? 2 : 0)}%`, background: r.color }} />
            </div>
            {r.sub && <p className="mt-1 text-xs text-muted">{r.sub}</p>}
          </li>
        );
      })}
    </ul>
  );
}

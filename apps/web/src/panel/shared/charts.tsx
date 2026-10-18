'use client';

import { cn, formatMoney } from '@cumavi-pos/ui';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Charts of the panel (Recharts, docs/paneles/README.md §4) with the colors of
// the design tokens. Store pages never import this file (PAN-S rules).

export interface ChartSeries {
  key: string;
  label: string;
  /** A token color: `var(--color-ink)`. */
  color: string;
}

/** Vertical bars per period; values are Bs unless `format` says otherwise. */
export function PeriodChart({
  data,
  series,
  label,
  format = formatMoney,
  stacked = false,
  className,
}: {
  data: ({ label: string } & Record<string, number | string>)[];
  series: ChartSeries[];
  /** One bar per period with the series on top of each other. */
  stacked?: boolean;
  /** Accessible name of the chart; the same numbers are in the tables below it. */
  label: string;
  format?: (value: number) => string;
  className?: string;
}) {
  const compact = (value: number) =>
    Math.abs(value) >= 1000 ? `${Math.round(value / 100) / 10} mil` : String(Math.round(value));
  return (
    <figure className={cn('h-64 w-full', className)} aria-label={label} role="img">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-divider-soft)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--color-secondary)', fontSize: 12 }}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={56}
            tick={{ fill: 'var(--color-secondary)', fontSize: 12 }}
            tickFormatter={compact}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-surface-muted)' }}
            formatter={(value, name) => [format(Number(value)), String(name)]}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid var(--color-divider)',
              background: 'var(--color-surface)',
              fontSize: 13,
            }}
          />
          {series.map((item, index) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              fill={item.color}
              stackId={stacked ? 'stack' : undefined}
              // Only the top of a stack is rounded.
              radius={!stacked || index === series.length - 1 ? [6, 6, 0, 0] : 0}
              maxBarSize={36}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

/** Ranked horizontal bars as a list: name, bar and value (method, branch, seller…). */
export function BarList({
  items,
  format = formatMoney,
  emptyLabel,
}: {
  items: { key: string; label: string; value: number; detail?: string }[];
  format?: (value: number) => string;
  emptyLabel: string;
}) {
  const max = Math.max(0, ...items.map((item) => item.value));
  if (items.length === 0) return <p className="text-sm text-secondary">{emptyLabel}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="min-w-0 truncate font-semibold">
              {item.label}
              {item.detail && <span className="font-normal text-secondary"> · {item.detail}</span>}
            </span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{format(item.value)}</span>
          </span>
          <span className="h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden>
            <span
              className="block h-full rounded-full bg-ink"
              style={{ width: `${max > 0 ? Math.max(2, (Math.max(0, item.value) / max) * 100) : 0}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

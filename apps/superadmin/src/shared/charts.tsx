import { cn } from '@cumavi-pos/ui';

// Small CSS charts of the superadmin (no chart library): columns per period
// and ranked bars. The numbers are also written next to each bar.

export function ColumnChart({
  items,
  label,
  className,
}: {
  items: { key: string; label: string; value: number }[];
  /** Accessible name; every column also has its value as text. */
  label: string;
  className?: string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <figure aria-label={label} className={cn('flex h-48 items-end gap-1.5', className)}>
      {items.map((item) => (
        <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[11px] font-semibold text-secondary tabular-nums">{item.value || ''}</span>
          <span
            className="w-full max-w-9 rounded-t-md bg-ink"
            style={{ height: `${Math.max(item.value > 0 ? 4 : 1, (item.value / max) * 100)}%`, opacity: item.value > 0 ? 1 : 0.15 }}
            aria-hidden
          />
          <span className="w-full truncate text-center text-[11px] text-secondary">{item.label}</span>
        </div>
      ))}
    </figure>
  );
}

export function BarList({
  items,
  emptyLabel,
  format = String,
}: {
  items: { key: string; label: string; value: number; detail?: string }[];
  emptyLabel: string;
  format?: (value: number) => string;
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
              style={{ width: `${max > 0 ? Math.max(2, (item.value / max) * 100) : 0}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

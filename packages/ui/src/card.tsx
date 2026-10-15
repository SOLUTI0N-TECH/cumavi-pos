import type { ComponentProps, ReactNode } from 'react';

import { cn } from './lib/cn';

/** White surface with the POS card radius. */
export function Card({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn('rounded-2xl border border-divider bg-surface p-5 sm:p-6', className)}
      {...props}
    />
  );
}

/** Title row of a card, with an optional action on the right. */
export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-4 flex items-start justify-between gap-4', className)}>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {description && <p className="text-sm text-secondary">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Big number with its label, for dashboards. */
export function StatCard({
  label,
  value,
  detail,
  className,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn('flex flex-col gap-1', className)}>
      <span className="text-sm font-semibold text-secondary">{label}</span>
      <span className="text-2xl font-bold tracking-tight tabular-nums">{value}</span>
      {detail && <span className="text-[13px] text-secondary">{detail}</span>}
    </Card>
  );
}

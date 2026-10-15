import { cn } from './lib/cn';

/** Gray placeholder block shown while data loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-divider', className)} />;
}

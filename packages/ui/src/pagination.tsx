import { ChevronLeft, ChevronRight } from 'lucide-react';

import { buttonClasses } from './button';
import { cn } from './lib/cn';

export interface PaginationProps {
  /** 1-based page, as the API's `{ items, total, page, limit }`. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** "Página 2 de 5"-style text, already translated. */
  summary: string;
  previousLabel: string;
  nextLabel: string;
  className?: string;
}

/** Previous / next pager for server-paginated lists. */
export function Pagination({
  page,
  pageCount,
  onPageChange,
  summary,
  previousLabel,
  nextLabel,
  className,
}: PaginationProps) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={summary} className={cn('flex items-center justify-between gap-3 pt-4', className)}>
      <span className="text-sm text-secondary">{summary}</span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label={previousLabel}
          className={buttonClasses('secondary', 'sm')}
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          aria-label={nextLabel}
          className={buttonClasses('secondary', 'sm')}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}

/** Number of pages for a total and a page size. */
export function pageCountOf(total: number, limit: number): number {
  return Math.max(1, Math.ceil(total / Math.max(limit, 1)));
}

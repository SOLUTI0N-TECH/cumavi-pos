'use client';

import { Search, X } from 'lucide-react';
import { type ComponentProps, forwardRef } from 'react';

import { inputClasses } from './input';
import { cn } from './lib/cn';

export interface SearchFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange'> {
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the field (there is no visible label). */
  label: string;
  clearLabel: string;
}

/** Search box with a magnifier and a clear button, like AppSearchField in the app. */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onValueChange, label, clearLabel, className, ...props },
  ref,
) {
  return (
    <div className={cn('relative w-full', className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-secondary" />
      <input
        ref={ref}
        type="search"
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn(inputClasses(), 'pr-11 pl-10 [&::-webkit-search-cancel-button]:hidden')}
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => onValueChange('')}
          aria-label={clearLabel}
          className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-secondary transition hover:bg-surface-muted"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
});

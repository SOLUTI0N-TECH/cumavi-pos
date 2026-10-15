import { type ComponentProps, forwardRef } from 'react';

import { cn } from './lib/cn';

/** Class names of a text input, shared by Input, Textarea and selects. */
export function inputClasses(invalid = false): string {
  return cn(
    'h-11 w-full rounded-lg border bg-surface px-4 text-[15px] text-primary transition-colors',
    'hover:border-ink-soft focus-visible:border-ink focus-visible:outline-none',
    'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-placeholder',
    invalid ? 'border-error' : 'border-border-soft',
  );
}

export interface InputProps extends ComponentProps<'input'> {
  invalid?: boolean;
}

/** Single-line text input in the POS style. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { invalid = false, className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(inputClasses(invalid), className)}
      {...props}
    />
  );
});

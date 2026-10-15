import type { ReactNode } from 'react';

import { cn } from './lib/cn';

export interface FieldProps {
  /** Id of the control, so the label and messages point at it. */
  htmlFor: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Label, control, and a hint or an error below it. The control should set
 * `aria-describedby={fieldMessageId(htmlFor)}` to read the message aloud.
 */
export function Field({ htmlFor, label, hint, error, children, className }: FieldProps) {
  const message = error ?? hint;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-primary">
        {label}
      </label>
      {children}
      {message && (
        <p
          id={fieldMessageId(htmlFor)}
          className={cn('text-[13px]', error ? 'text-error-text' : 'text-secondary')}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function fieldMessageId(htmlFor: string): string {
  return `${htmlFor}-message`;
}

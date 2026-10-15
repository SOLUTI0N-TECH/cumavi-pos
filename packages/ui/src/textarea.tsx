import { type ComponentProps, forwardRef } from 'react';

import { inputClasses } from './input';
import { cn } from './lib/cn';

export interface TextareaProps extends ComponentProps<'textarea'> {
  invalid?: boolean;
}

/** Multi-line text input in the POS style: reasons, notes, descriptions. */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid = false, className, rows = 3, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(inputClasses(invalid), 'h-auto min-h-24 resize-y py-3 leading-relaxed', className)}
      {...props}
    />
  );
});

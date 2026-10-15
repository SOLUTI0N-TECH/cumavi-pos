import { ChevronDown } from 'lucide-react';
import { type ComponentProps, forwardRef } from 'react';

import { inputClasses } from './input';
import { cn } from './lib/cn';

export interface SelectProps extends ComponentProps<'select'> {
  invalid?: boolean;
}

/**
 * Native select in the POS style: keyboard, screen readers and the phone's
 * own picker work without extra code.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { invalid = false, className, children, ...props },
  ref,
) {
  return (
    <div className={cn('relative', className)}>
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(inputClasses(invalid), 'cursor-pointer appearance-none pr-10')}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-secondary"
      />
    </div>
  );
});

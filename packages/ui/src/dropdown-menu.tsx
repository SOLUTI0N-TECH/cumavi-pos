'use client';

import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { type ComponentProps, forwardRef } from 'react';

import { cn } from './lib/cn';

/**
 * Accessible menu (Radix): account menu, business and branch switchers, row actions.
 * Not modal by default: a modal menu that opens a dialog from one of its items
 * can leave `pointer-events: none` on the body after the dialog closes.
 */
export function DropdownMenu({ modal = false, ...props }: ComponentProps<typeof RadixMenu.Root>) {
  return <RadixMenu.Root modal={modal} {...props} />;
}
export const DropdownMenuTrigger = RadixMenu.Trigger;
export const DropdownMenuGroup = RadixMenu.Group;
export const DropdownMenuRadioGroup = RadixMenu.RadioGroup;

export const DropdownMenuContent = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof RadixMenu.Content>
>(function DropdownMenuContent({ className, sideOffset = 6, align = 'end', ...props }, ref) {
  return (
    <RadixMenu.Portal>
      <RadixMenu.Content
        ref={ref}
        sideOffset={sideOffset}
        align={align}
        className={cn(
          'z-50 min-w-56 animate-fade-in rounded-xl border border-divider bg-surface p-1.5 shadow-xl',
          className,
        )}
        {...props}
      />
    </RadixMenu.Portal>
  );
});

const itemClasses =
  'flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-3 py-2 text-[15px] text-primary outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-muted';

export const DropdownMenuItem = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof RadixMenu.Item> & { destructive?: boolean }
>(function DropdownMenuItem({ className, destructive = false, ...props }, ref) {
  return (
    <RadixMenu.Item
      ref={ref}
      className={cn(itemClasses, destructive && 'text-error-text', className)}
      {...props}
    />
  );
});

export const DropdownMenuRadioItem = forwardRef<
  HTMLDivElement,
  ComponentProps<typeof RadixMenu.RadioItem>
>(function DropdownMenuRadioItem({ className, children, ...props }, ref) {
  return (
    <RadixMenu.RadioItem ref={ref} className={cn(itemClasses, 'pr-8', className)} {...props}>
      {children}
      <RadixMenu.ItemIndicator className="absolute right-3 size-2 rounded-full bg-ink" />
    </RadixMenu.RadioItem>
  );
});

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof RadixMenu.Label>) {
  return (
    <RadixMenu.Label
      className={cn('px-3 pt-2 pb-1 text-xs font-semibold uppercase text-secondary', className)}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof RadixMenu.Separator>) {
  return <RadixMenu.Separator className={cn('my-1.5 h-px bg-divider', className)} {...props} />;
}

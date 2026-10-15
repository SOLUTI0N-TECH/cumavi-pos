'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from './lib/cn';

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  closeLabel: string;
  side?: 'left' | 'right';
  /** Visually hide the title, e.g. when the content already shows a brand. */
  hideTitle?: boolean;
  children: ReactNode;
  className?: string;
}

/** Side panel (Radix dialog): the panel menu on phones, filters, row details. */
export function Sheet({
  open,
  onOpenChange,
  title,
  closeLabel,
  side = 'right',
  hideTitle = false,
  children,
  className,
}: SheetProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 animate-fade-in bg-ink-strong/55" />
        <RadixDialog.Content
          className={cn(
            'fixed inset-y-0 z-50 flex w-[min(320px,calc(100vw-3rem))] flex-col bg-surface shadow-2xl',
            side === 'left' ? 'left-0 animate-slide-in' : 'right-0 animate-fade-in',
            className,
          )}
        >
          <div className="flex items-center justify-between gap-4 border-b border-divider px-4 py-3">
            <RadixDialog.Title className={cn('text-lg font-bold', hideTitle && 'sr-only')}>
              {title}
            </RadixDialog.Title>
            <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
            <RadixDialog.Close
              aria-label={closeLabel}
              className="ml-auto flex size-10 items-center justify-center rounded-md border border-divider text-secondary transition hover:bg-surface-muted"
            >
              <X className="size-5" />
            </RadixDialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

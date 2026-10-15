'use client';

import { type ReactNode, useState } from 'react';

import { Button } from './button';
import { Dialog } from './dialog';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel: string;
  tone?: 'primary' | 'danger';
  /** Runs the action; a rejection keeps the dialog open and shows `errorText(error)`. */
  onConfirm: () => Promise<void>;
  errorText: (error: unknown) => string;
}

/** "Are you sure?" for actions that change data, with a busy state and inline errors. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel,
  cancelLabel,
  closeLabel,
  tone = 'primary',
  onConfirm,
  errorText,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(next: boolean) {
    if (busy) return;
    if (!next) setError(null);
    onOpenChange(next);
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change} title={title} closeLabel={closeLabel}>
      <div className="text-[15px] text-secondary">{message}</div>
      {error && (
        <p role="alert" className="rounded-xl bg-error-surface px-4 py-3 text-[15px] text-error-text">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={() => change(false)} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={tone} loading={busy} onClick={confirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

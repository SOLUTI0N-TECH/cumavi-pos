'use client';

import { Button, Dialog, Field, fieldMessageId, Textarea } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { isValidReason, MIN_REASON_LENGTH } from '@/features/businesses/domain/admin-business';
import { useErrorText } from './use-error-text';

export interface ActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  /** Ask for a reason that goes to the audit log (ADM-R2). */
  requireReason?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}

/** Confirmation of a platform action, optionally with a reason. Errors stay inside the dialog. */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel,
  tone,
  requireReason = false,
  onConfirm,
}: ActionDialogProps) {
  const t = useTranslations('common');
  const errorText = useErrorText();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      setReason('');
      setError(null);
    }
    onOpenChange(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (requireReason && !isValidReason(reason)) {
      setError(t('reasonTooShort', { min: MIN_REASON_LENGTH }));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      setReason('');
      onOpenChange(false);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close} title={title} closeLabel={t('close')}>
      <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{message}</p>
        {requireReason ? (
          <Field
            htmlFor="action-reason"
            label={t('reasonLabel')}
            hint={t('reasonHint', { min: MIN_REASON_LENGTH })}
            error={error ?? undefined}
          >
            <Textarea
              id="action-reason"
              value={reason}
              invalid={Boolean(error)}
              aria-describedby={fieldMessageId('action-reason')}
              onChange={(event) => setReason(event.target.value)}
              autoFocus
            />
          </Field>
        ) : (
          error && (
            <p role="alert" className="text-[13px] text-error-text">
              {error}
            </p>
          )
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => close(false)} disabled={busy}>
            {t('cancel')}
          </Button>
          <Button type="submit" variant={tone} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

'use client';

import { Button, Dialog } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { TextField } from '@/panel/shared/form-fields';
import { useErrorText } from '@/panel/shared/use-error-text';

/** One text field in a dialog: renaming a category or a variant value. */
export function NameDialog({
  title,
  label,
  initial,
  maxLength,
  validate,
  onSubmit,
  onClose,
}: {
  title: string;
  label: string;
  initial: string;
  maxLength?: number;
  /** Validation code of `panel.validation`, or null when the name is fine. */
  validate?: (name: string) => string | null;
  onSubmit: (name: string) => Promise<void> | void;
  onClose: () => void;
}) {
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validate?.(name);
    if (problem) {
      setError(problem);
      return;
    }
    if (name.trim() === initial.trim()) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onSubmit(name.trim());
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()} title={title} closeLabel={common('close')}>
      <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
        <TextField
          id="name-dialog-field"
          label={label}
          value={name}
          maxLength={maxLength}
          autoFocus
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

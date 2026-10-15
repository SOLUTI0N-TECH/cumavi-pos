'use client';

import { Button, Card, CardHeader, ConfirmDialog, Dialog, StatusPill } from '@cumavi-pos/ui';
import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { TextField } from '@/panel/shared/form-fields';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useRelativeTime } from '@/panel/shared/use-relative-time';
import { type CashRegister, cashRegisterNameSchema } from '../domain/branch';
import { useBranchMutations } from './use-branches';

/** Cash registers of a branch (CJA-R1, CJA-R2); sessions open and close in the POS app. */
export function CashRegistersCard({
  branchId,
  registers,
  editable,
}: {
  branchId: string;
  registers: CashRegister[];
  editable: boolean;
}) {
  const t = useTranslations('panel.branches');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const relativeTime = useRelativeTime();
  const { createRegister, updateRegister } = useBranchMutations();
  const [naming, setNaming] = useState<CashRegister | 'new' | null>(null);
  const [toggling, setToggling] = useState<CashRegister | null>(null);

  return (
    <Card>
      <CardHeader
        title={t('registersTitle')}
        description={t('registersDescription')}
        action={
          editable ? (
            <Button size="sm" variant="secondary" onClick={() => setNaming('new')}>
              <Plus className="size-4" />
              {t('addRegister')}
            </Button>
          ) : undefined
        }
      />
      <ul className="flex flex-col divide-y divide-divider-soft">
        {registers.map((register) => (
          <li key={register.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="font-semibold">{register.name}</span>
            {register.openSession ? (
              <StatusPill tone="success" dot>
                {t('openSince', {
                  name: register.openSession.openedBy,
                  time: relativeTime(register.openSession.openedAt),
                })}
              </StatusPill>
            ) : (
              !register.isActive && <StatusPill tone="neutral">{t('registerInactive')}</StatusPill>
            )}
            {editable && (
              <span className="ml-auto flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setNaming(register)}>
                  <Pencil className="size-4" />
                  {t('rename')}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setToggling(register)}>
                  {register.isActive ? t('deactivate') : t('activate')}
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>

      {naming && (
        <RegisterNameDialog
          title={naming === 'new' ? t('addRegister') : t('renameTitle', { name: naming.name })}
          initial={naming === 'new' ? '' : naming.name}
          onClose={() => setNaming(null)}
          onSubmit={async (name) => {
            if (naming === 'new') {
              await createRegister.mutateAsync({ branchId, name });
              toast.success(t('registerCreated'));
            } else {
              await updateRegister.mutateAsync({ branchId, id: naming.id, patch: { name } });
              toast.success(t('renamed'));
            }
          }}
        />
      )}
      {toggling && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setToggling(null)}
          title={
            toggling.isActive
              ? t('deactivateTitle', { name: toggling.name })
              : t('activateTitle', { name: toggling.name })
          }
          message={toggling.isActive ? t('registerDeactivateMessage') : t('registerActivateMessage')}
          confirmLabel={toggling.isActive ? t('deactivate') : t('activate')}
          cancelLabel={common('cancel')}
          closeLabel={common('close')}
          tone={toggling.isActive ? 'danger' : 'primary'}
          errorText={errorText}
          onConfirm={async () => {
            await updateRegister.mutateAsync({ branchId, id: toggling.id, patch: { isActive: !toggling.isActive } });
            toast.success(toggling.isActive ? t('registerDeactivated') : t('registerActivated'));
          }}
        />
      )}
    </Card>
  );
}

function RegisterNameDialog({
  title,
  initial,
  onClose,
  onSubmit,
}: {
  title: string;
  initial: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const t = useTranslations('panel.branches');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = cashRegisterNameSchema.safeParse(name);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(parsed.data);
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
          id="register-name"
          label={t('registerName')}
          value={name}
          error={error}
          autoFocus
          onChange={(event) => setName(event.target.value)}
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

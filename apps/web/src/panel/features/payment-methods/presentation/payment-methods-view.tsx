'use client';

import { Button, cn, Dialog, EmptyState, Field, fieldMessageId, StatusPill, Switch, Textarea } from '@cumavi-pos/ui';
import {
  ArrowDown,
  ArrowUp,
  Banknote,
  CreditCard,
  ImageUp,
  Landmark,
  type LucideIcon,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type FormEvent, type ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';

import { moveInOrder } from '@/panel/features/catalog/domain/category';
import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import {
  canDeactivate,
  NAME_MAX,
  type PaymentMethod,
  paymentMethodNameProblem,
  type PaymentMethodType,
  typesForNewMethod,
} from '../domain/payment-method';
import { usePaymentMethodMutations, usePaymentMethods } from './use-payment-methods';

export const METHOD_ICONS: Record<PaymentMethodType, LucideIcon> = {
  cash: Banknote,
  qr: QrCode,
  card: CreditCard,
  bank_transfer: Landmark,
  other: Wallet,
};

const QR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_QR_BYTES = 2 * 1024 * 1024;

/** Configuración → Métodos de pago (N4): the methods of the POS, the cash register and the store. */
export function PaymentMethodsView() {
  const t = useTranslations('panel.paymentMethods');
  const methods = usePaymentMethods();
  const [editing, setEditing] = useState<PaymentMethod | 'new' | null>(null);

  return (
    <RequirePermission anyOf={['payment_method.manage']}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[15px] text-secondary">{t('description')}</p>
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="size-4" />
          {t('new')}
        </Button>
      </div>
      {methods.isPending ? (
        <PageSkeleton blocks={2} />
      ) : methods.isError ? (
        <LoadError error={methods.error} onRetry={() => methods.refetch()} />
      ) : methods.data.length === 0 ? (
        <EmptyState icon={<Wallet className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <MethodsList methods={methods.data} onEdit={setEditing} />
      )}
      {editing && methods.data && (
        <MethodDialog
          method={editing === 'new' ? null : editing}
          methods={methods.data}
          onClose={() => setEditing(null)}
        />
      )}
    </RequirePermission>
  );
}

function MethodsList({ methods, onEdit }: { methods: PaymentMethod[]; onEdit: (method: PaymentMethod) => void }) {
  const t = useTranslations('panel.paymentMethods');
  const errorText = useErrorText();
  const { update, reorder } = usePaymentMethodMutations();
  const serverOrder = methods.map((method) => method.id);
  const [moved, setMoved] = useState<{ base: string; ids: string[] } | null>(null);
  const order = moved && moved.base === serverOrder.join() ? moved.ids : serverOrder;
  const byId = new Map(methods.map((method) => [method.id, method]));

  async function move(id: string, to: number) {
    const next = moveInOrder(order, id, to);
    setMoved({ base: serverOrder.join(), ids: next });
    try {
      await reorder.mutateAsync(next);
    } catch (error) {
      setMoved(null);
      toast.error(errorText(error));
    }
  }

  async function toggle(method: PaymentMethod, isActive: boolean) {
    if (!isActive && !canDeactivate(methods.filter((candidate) => candidate.isActive), method.id)) {
      toast.error(errorText('paymentMethodRequired'));
      return;
    }
    try {
      await update.mutateAsync({ id: method.id, patch: { isActive } });
      toast.success(isActive ? t('activated', { name: method.name }) : t('deactivated', { name: method.name }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <ol className="flex flex-col divide-y divide-divider-soft rounded-2xl border border-divider bg-surface">
      {order.map((id, index) => {
        const method = byId.get(id);
        if (!method) return null;
        const Icon = METHOD_ICONS[method.type];
        return (
          <li key={id} className={cn('flex flex-wrap items-center gap-3 px-4 py-3', !method.isActive && 'bg-surface-muted/60')}>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background">
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-semibold">{method.name}</span>
              <span className="flex flex-wrap gap-1.5">
                <StatusPill tone="neutral">{t(`types.${method.type}`)}</StatusPill>
                {method.showOnline && method.isActive && <StatusPill tone="success">{t('online')}</StatusPill>}
                {method.requiresReference && <StatusPill tone="info">{t('reference')}</StatusPill>}
                {method.qrUrl && <StatusPill tone="info">{t('hasQr')}</StatusPill>}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <IconButton label={t('moveUp', { name: method.name })} disabled={index === 0} onClick={() => move(id, index - 1)}>
                <ArrowUp className="size-4" />
              </IconButton>
              <IconButton
                label={t('moveDown', { name: method.name })}
                disabled={index === order.length - 1}
                onClick={() => move(id, index + 1)}
              >
                <ArrowDown className="size-4" />
              </IconButton>
              <IconButton label={t('edit', { name: method.name })} onClick={() => onEdit(method)}>
                <Pencil className="size-4" />
              </IconButton>
              <Switch
                className="ml-2 items-center"
                checked={method.isActive}
                onCheckedChange={(checked) => toggle(method, checked)}
                label={<span className="sr-only">{t('active', { name: method.name })}</span>}
              />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="size-9 shrink-0 px-0 disabled:opacity-30"
    >
      {children}
    </Button>
  );
}

function MethodDialog({
  method,
  methods,
  onClose,
}: {
  method: PaymentMethod | null;
  methods: PaymentMethod[];
  onClose: () => void;
}) {
  const t = useTranslations('panel.paymentMethods');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { create, update, uploadQr } = usePaymentMethodMutations();
  const [name, setName] = useState(method?.name ?? '');
  const [type, setType] = useState<PaymentMethodType>(method?.type ?? 'qr');
  const [details, setDetails] = useState(method?.details ?? '');
  const [showOnline, setShowOnline] = useState(method?.showOnline ?? false);
  const [requiresReference, setRequiresReference] = useState(method?.requiresReference ?? type !== 'cash');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(method?.qrUrl ?? null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const isCash = method?.type === 'cash';
  const takesQr = type !== 'cash';

  function pickQr(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!QR_TYPES.includes(file.type)) return void toast.error(t('qrInvalidType'));
    if (file.size > MAX_QR_BYTES) return void toast.error(t('qrTooLarge'));
    setQrFile(file);
    setQrPreview(URL.createObjectURL(file));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = paymentMethodNameProblem(methods, name, method?.id);
    if (problem) {
      setNameError(problem);
      return;
    }
    setBusy(true);
    try {
      const fields = { name: name.trim(), showOnline, requiresReference, details: details.trim() || null };
      const saved = method
        ? await update.mutateAsync({
            id: method.id,
            patch: { ...fields, ...(method.qrUrl && !qrPreview ? { qrFileId: null } : {}) },
          })
        : await create.mutateAsync({ ...fields, type });
      if (qrFile && takesQr) await uploadQr.mutateAsync({ id: saved.id, file: qrFile });
      toast.success(method ? t('saved') : t('created', { name: saved.name }));
      onClose();
    } catch (error) {
      setNameError(undefined);
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={method ? t('editTitle', { name: method.name }) : t('newTitle')}
      closeLabel={common('close')}
      className="sm:w-[min(560px,calc(100vw-2rem))]"
    >
      <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
        <TextField
          id="method-name"
          label={t('name')}
          value={name}
          maxLength={NAME_MAX}
          placeholder={t('namePlaceholder')}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
          }}
        />
        <SelectField
          id="method-type"
          label={t('type')}
          hint={isCash ? t('cashTypeHint') : t('typeHint')}
          value={type}
          disabled={Boolean(method)}
          onChange={(event) => setType(event.target.value as PaymentMethodType)}
        >
          {(isCash ? (['cash'] as PaymentMethodType[]) : typesForNewMethod()).map((candidate) => (
            <option key={candidate} value={candidate}>
              {t(`types.${candidate}`)}
            </option>
          ))}
        </SelectField>
        <Field htmlFor="method-details" label={t('details')} hint={t('detailsHint')}>
          <Textarea
            id="method-details"
            rows={3}
            maxLength={500}
            value={details}
            aria-describedby={fieldMessageId('method-details')}
            onChange={(event) => setDetails(event.target.value)}
          />
        </Field>
        {takesQr && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t('qr')}</span>
            <div className="flex items-center gap-4">
              {qrPreview ? (
                // Uploaded QR images come from the API's storage.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrPreview} alt={t('qrAlt', { name: name || '—' })} className="size-28 rounded-xl border border-divider object-contain" />
              ) : (
                <span className="flex size-28 items-center justify-center rounded-xl border border-dashed border-border-soft text-placeholder">
                  <QrCode className="size-8" />
                </span>
              )}
              <div className="flex flex-col gap-2">
                <Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>
                  <ImageUp className="size-4" />
                  {qrPreview ? t('qrChange') : t('qrUpload')}
                </Button>
                {qrPreview && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setQrFile(null);
                      setQrPreview(null);
                    }}
                  >
                    <Trash2 className="size-4" />
                    {t('qrRemove')}
                  </Button>
                )}
              </div>
            </div>
            <p className="text-[13px] text-secondary">{t('qrHint')}</p>
            <input ref={fileInput} type="file" accept={QR_TYPES.join(',')} hidden onChange={pickQr} />
          </div>
        )}
        <Switch checked={showOnline} onCheckedChange={setShowOnline} label={t('showOnline')} description={t('showOnlineHint')} />
        <Switch
          checked={requiresReference}
          onCheckedChange={setRequiresReference}
          label={t('requiresReference')}
          description={t('requiresReferenceHint')}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {method ? common('save') : common('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Small card for other screens: the method's icon and name. */
export function MethodBadge({ name, type }: { name: string; type: PaymentMethodType }) {
  const Icon = METHOD_ICONS[type];
  return (
    <span className="inline-flex items-center gap-2">
      <Icon className="size-4 text-secondary" />
      {name}
    </span>
  );
}

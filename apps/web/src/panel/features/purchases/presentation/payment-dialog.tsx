'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import { Button, Dialog, Field, formatMoney, Input, Select, Switch } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useOpenSessions } from '@/panel/features/cash/presentation/use-cash';
import { parseAmount } from '@/panel/features/catalog/domain/product-draft';
import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { usePaymentMethods } from '@/panel/features/payment-methods/presentation/use-payment-methods';
import { useErrorText } from '@/panel/shared/use-error-text';
import { balanceOf, type PurchaseOrder } from '../domain/purchase';
import { usePurchaseMutations } from './use-purchases';

/** COM-R7 and COM-R8: a payment to the supplier, optionally with cash from an open register. */
export function PaymentDialog({ order, onClose }: { order: PurchaseOrder; onClose: () => void }) {
  const t = useTranslations('panel.purchases.payment');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { canIn } = useActiveBusiness();
  const methods = usePaymentMethods();
  const sessionQueries = useOpenSessions();
  const branchName = useBranchNames();
  const { pay } = usePurchaseMutations();
  const due = balanceOf(order);
  const active = (methods.data ?? []).filter((method) => method.isActive);
  const [methodId, setMethodId] = useState('');
  const [amount, setAmount] = useState(String(due));
  const [reference, setReference] = useState('');
  const [fromRegister, setFromRegister] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [paymentId] = useState(() => uuidv7());
  const method = active.find((candidate) => candidate.id === methodId) ?? null;
  // Cash out of a register needs cash.movement in its branch (COM-R8).
  const sessions = sessionQueries
    .flatMap((query) => query.data ?? [])
    .filter((session) => canIn('cash.movement', session.branchId));
  const session = sessions.find((candidate) => candidate.id === sessionId) ?? null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = parseAmount(amount);
    const next: Record<string, string> = {};
    if (!method) next.method = 'paymentMethodRequired';
    if (!(value > 0) || Math.abs(Math.round(value * 100) - value * 100) > 1e-6) next.amount = 'invalidAmount';
    else if (Math.round(value * 100) > Math.round(due * 100)) next.amount = 'paymentExceedsDue';
    if (method?.requiresReference && !reference.trim()) next.reference = 'paymentReferenceRequired';
    if (method?.isCash && fromRegister && !session) next.session = 'cashSessionRequired';
    else if (session && session.expectedAmount !== null && value > session.expectedAmount) next.amount = 'insufficientCash';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      const updated = await pay.mutateAsync({
        id: order.id,
        input: {
          id: paymentId,
          paymentMethodId: method!.id,
          amount: value,
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          ...(method!.isCash && fromRegister && session ? { fromCashSessionId: session.id } : {}),
        },
      });
      toast.success(
        updated.paymentStatus === 'paid'
          ? t('paidInFull', { number: order.number })
          : t('paid', { amount: formatMoney(value), due: formatMoney(balanceOf(updated)) }),
      );
      onClose();
    } catch (error) {
      const code = isApiError(error) ? error.code : null;
      if (code === 'paymentExceedsDue' || code === 'insufficientCash' || code === 'invalidAmount') setErrors({ amount: code });
      else if (code === 'paymentReferenceRequired') setErrors({ reference: code });
      else if (code === 'cashSessionNotOpen') setErrors({ session: code });
      else toast.error(errorText(error));
    }
  }

  const fieldError = (key: string) => (errors[key] ? errorText(errors[key]) : undefined);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pay.isPending && onClose()}
      title={t('title', { number: order.number })}
      closeLabel={common('close')}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">
          {t('due', { due: formatMoney(due), supplier: order.supplierName })}
        </p>
        <Field htmlFor="payment-method" label={t('method')} error={fieldError('method')}>
          <Select
            id="payment-method"
            value={methodId}
            invalid={Boolean(errors.method)}
            onChange={(event) => {
              setMethodId(event.target.value);
              setFromRegister(false);
              setErrors({});
            }}
          >
            <option value="" disabled>
              {methods.isPending ? '…' : t('chooseMethod')}
            </option>
            {active.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field htmlFor="payment-amount" label={t('amount')} error={fieldError('amount')}>
            <Input
              id="payment-amount"
              inputMode="decimal"
              value={amount}
              invalid={Boolean(errors.amount)}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Field
            htmlFor="payment-reference"
            label={method?.requiresReference ? t('reference') : t('referenceOptional')}
            hint={t('referenceHint')}
            error={fieldError('reference')}
          >
            <Input
              id="payment-reference"
              maxLength={60}
              value={reference}
              invalid={Boolean(errors.reference)}
              onChange={(event) => setReference(event.target.value)}
            />
          </Field>
        </div>
        {method?.isCash && (
          <div className="flex flex-col gap-3 rounded-xl border border-divider p-4">
            <Switch
              checked={fromRegister}
              onCheckedChange={setFromRegister}
              disabled={sessions.length === 0}
              label={t('fromRegister')}
              description={sessions.length === 0 ? t('noOpenRegisters') : t('fromRegisterHint')}
            />
            {fromRegister && (
              <Field htmlFor="payment-session" label={t('register')} error={fieldError('session')}>
                <Select
                  id="payment-session"
                  value={sessionId}
                  invalid={Boolean(errors.session)}
                  onChange={(event) => setSessionId(event.target.value)}
                >
                  <option value="" disabled>
                    {t('chooseRegister')}
                  </option>
                  {sessions.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.expectedAmount !== null
                        ? t('registerOption', {
                            register: candidate.cashRegisterName,
                            branch: branchName(candidate.branchId),
                            amount: formatMoney(candidate.expectedAmount),
                          })
                        : `${candidate.cashRegisterName} · ${branchName(candidate.branchId)}`}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={pay.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={pay.isPending}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

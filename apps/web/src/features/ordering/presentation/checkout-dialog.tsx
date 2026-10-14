'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import type { CartLine } from '@/features/cart/domain/cart';
import { useCartStore } from '@/features/cart/state/cart-store';
import { unitPrice, variantLabel } from '@/features/catalog/domain/product-rules';
import { useStore } from '@/features/catalog/presentation/store-context';
import { cn } from '@/shared/lib/cn';
import { formatMoney } from '@/shared/lib/money';
import { Button } from '@/shared/ui/button';
import { Chip } from '@/shared/ui/chip';
import { Dialog } from '@/shared/ui/dialog';
import { orderRepository } from '../data';
import { BOLIVIA_COUNTRY_CODE } from '../domain/bolivian-phone';
import {
  type CheckoutInput,
  type CheckoutValues,
  checkoutSchema,
} from '../domain/checkout-schema';
import type { OrderLine } from '../domain/order';
import { OrderRejectedError, type OrderRejection } from '../domain/order-repository';

type ErrorKey = 'nameRequired' | 'phoneInvalid' | 'addressRequired' | 'noteTooLong';

const inputClass =
  'h-13 w-full rounded-lg border border-border bg-surface px-4 text-base font-medium outline-none transition focus:border-ink';

function toOrderLine(line: CartLine): OrderLine {
  return {
    productId: line.product.id,
    productName: line.product.name,
    variantId: line.variant?.id,
    variantLabel: line.variant ? variantLabel(line.variant) : undefined,
    unitPrice: unitPrice(line.product, line.variant),
    quantity: line.quantity,
  };
}

/** "Tus datos": who orders, how it is delivered and how it is paid. */
export function CheckoutDialog({
  open,
  onOpenChange,
  lines,
  total,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lines: CartLine[];
  total: number;
}) {
  const t = useTranslations('checkout');
  const payment = useTranslations('payment');
  const confirmation = useTranslations('confirmation');
  const router = useRouter();
  const store = useStore();
  const clearCart = useCartStore((state) => state.clear);
  const [failed, setFailed] = useState(false);
  const [rejection, setRejection] = useState<OrderRejection>();
  const pickupBranches = store.branches.filter((branch) => branch.pickupEnabled);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutInput, unknown, CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      name: '',
      phone: '',
      fulfillment: store.fulfillment[0] ?? 'pickup',
      address: '',
      note: '',
      paymentMethodId: store.paymentOptions[0]?.id ?? '',
      branchId: pickupBranches[0]?.id ?? '',
    },
  });
  const fulfillment = useWatch({ control, name: 'fulfillment' });
  const branchId = useWatch({ control, name: 'branchId' });
  const pickupBranch =
    pickupBranches.find((branch) => branch.id === branchId) ?? pickupBranches[0];

  const errorText = (key: string | undefined) =>
    key ? t(`errors.${key as ErrorKey}`) : undefined;

  async function placeOrder(values: CheckoutValues) {
    setFailed(false);
    setRejection(undefined);
    const option =
      store.paymentOptions.find((o) => o.id === values.paymentMethodId) ??
      store.paymentOptions[0];
    try {
      const order = await orderRepository().place({
        storeSlug: store.slug,
        customer: {
          ...values,
          paymentMethod: option?.type ?? 'cash',
          paymentMethodId: option?.id ?? values.paymentMethodId,
          branchId: values.fulfillment === 'pickup' ? pickupBranch?.id : undefined,
        },
        lines: lines.map(toOrderLine),
      });
      clearCart(store.slug);
      toast.success(confirmation('placed', { number: order.number }));
      router.push(
        order.publicToken
          ? `/${store.slug}/pedido/confirmado?t=${order.publicToken}`
          : `/${store.slug}/pedido/confirmado?n=${order.number}`,
      );
    } catch (error) {
      if (error instanceof OrderRejectedError) {
        setRejection(error.reason);
        // Prices or stock changed: reload the catalog so the cart shows them.
        if (error.reason !== 'storeClosed') router.refresh();
      } else {
        setFailed(true);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('subtitle')}
      closeLabel={t('close')}
    >
      <form onSubmit={handleSubmit(placeOrder)} className="flex flex-col gap-4" noValidate>
        <Field label={t('name')} required error={errorText(errors.name?.message)}>
          <input
            {...register('name')}
            autoComplete="name"
            placeholder={t('namePlaceholder')}
            className={inputClass}
          />
        </Field>

        <Field label={t('phone')} required error={errorText(errors.phone?.message)}>
          <div className="flex gap-2">
            <span className="flex h-13 items-center rounded-lg border border-border bg-background px-3 text-base font-semibold text-ink-soft">
              +{BOLIVIA_COUNTRY_CODE}
            </span>
            <input
              {...register('phone')}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder={t('phonePlaceholder')}
              className={cn(inputClass, 'tabular-nums')}
            />
          </div>
        </Field>

        {store.fulfillment.length > 1 && (
          <Field label={t('fulfillment')}>
            <Controller
              control={control}
              name="fulfillment"
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2">
                  {store.fulfillment.map((option) => (
                    <Chip
                      key={option}
                      selected={field.value === option}
                      onClick={() => field.onChange(option)}
                      className="justify-center"
                    >
                      {t(option)}
                    </Chip>
                  ))}
                </div>
              )}
            />
          </Field>
        )}

        {fulfillment === 'delivery' ? (
          <Field label={t('address')} required error={errorText(errors.address?.message)}>
            <input
              {...register('address')}
              autoComplete="street-address"
              placeholder={t('addressPlaceholder')}
              className={inputClass}
            />
          </Field>
        ) : (
          <>
            {pickupBranches.length > 1 && (
              <Field label={t('branch')}>
                <Controller
                  control={control}
                  name="branchId"
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {pickupBranches.map((branch) => (
                        <Chip
                          key={branch.id}
                          selected={field.value === branch.id}
                          onClick={() => field.onChange(branch.id)}
                          className="flex-1 basis-32 justify-center"
                        >
                          {branch.name}
                        </Chip>
                      ))}
                    </div>
                  )}
                />
              </Field>
            )}
            <p className="rounded-lg bg-background px-4 py-3 text-[15px] text-ink-soft">
              {t('pickupAt', { address: pickupBranch?.address || store.address })}
            </p>
          </>
        )}

        <Field label={t('note')} error={errorText(errors.note?.message)}>
          <textarea
            {...register('note')}
            rows={2}
            placeholder={t('notePlaceholder')}
            className="w-full resize-y rounded-lg border border-border bg-surface px-4 py-3 text-base outline-none transition focus:border-ink"
          />
        </Field>

        <Field label={t('payment')}>
          <Controller
            control={control}
            name="paymentMethodId"
            render={({ field }) => (
              <div className="flex flex-wrap gap-2">
                {store.paymentOptions.map((option) => (
                  <Chip
                    key={option.id}
                    selected={field.value === option.id}
                    onClick={() => field.onChange(option.id)}
                    className="flex-1 basis-24 justify-center"
                  >
                    {option.name || payment(option.type)}
                  </Chip>
                ))}
              </div>
            )}
          />
        </Field>

        {rejection && (
          <p
            role="alert"
            className="rounded-lg bg-error-surface px-4 py-3 text-[15px] font-semibold text-error-text"
          >
            {t(`rejected.${rejection}`)}
          </p>
        )}

        {failed && (
          <p className="rounded-lg bg-error-surface px-4 py-3 text-[15px] font-semibold text-error-text">
            {t('failed')}
          </p>
        )}

        <div className="flex items-baseline justify-between gap-3 rounded-lg bg-background px-4 py-3">
          <span className="text-[15px] text-secondary">{t('orderTotal')}</span>
          <span className="text-2xl font-bold tabular-nums">{formatMoney(total)}</span>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={isSubmitting || lines.length === 0}>
            {t('confirm')}
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('review')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Field({
  label,
  required = false,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[15px] font-semibold text-ink-soft">
        {label}
        {required && <span aria-hidden> *</span>}
      </span>
      {children}
      {error && (
        <span role="alert" className="text-sm font-medium text-error-text">
          {error}
        </span>
      )}
    </label>
  );
}

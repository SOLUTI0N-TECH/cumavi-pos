'use client';

import { Button, Chip, cn, formatMoney } from '@cumavi-pos/ui';
import { ArrowLeft, MessageCircle, Printer } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { changeOf, type SaleReceipt } from '../domain/sale';
import { useSaleReceipt } from './use-sales';

type Format = '80mm' | 'a4';

/** Comprobante of a sale: printed on an 80 mm thermal printer or A4, or sent by WhatsApp. */
export function ReceiptView({ saleId }: { saleId: string }) {
  const receipt = useSaleReceipt(saleId);
  return (
    <RequirePermission anyOf={['sale.view_own', 'sale.view_all']}>
      {receipt.isPending ? (
        <PageSkeleton blocks={1} />
      ) : receipt.isError ? (
        <LoadError error={receipt.error} onRetry={() => receipt.refetch()} />
      ) : (
        <ReceiptPage receipt={receipt.data} />
      )}
    </RequirePermission>
  );
}

function ReceiptPage({ receipt }: { receipt: SaleReceipt }) {
  const t = useTranslations('panel.sales.receipt');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const [format, setFormat] = useState<Format>('80mm');
  const { sale } = receipt;
  const message = useWhatsAppText(receipt);
  const phone = sale.customerPhone ? `591${sale.customerPhone}` : '';

  return (
    <div className="flex flex-col gap-5">
      {/* Page size of the printout; inline styles are allowed by the panel's CSP. */}
      <style>{`@page { size: ${format === '80mm' ? '80mm auto' : 'A4'}; margin: ${format === '80mm' ? '3mm' : '15mm'}; }`}</style>
      <div className="flex flex-col gap-3 print:hidden">
        <Link
          href={`/panel/${business.slug}/ventas/${sale.id}/`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back', { number: sale.number })}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-2" role="group" aria-label={t('format')}>
            {(['80mm', 'a4'] as const).map((value) => (
              <Chip key={value} className="h-9 text-sm" selected={format === value} onClick={() => setFormat(value)}>
                {t(`formats.${value}`)}
              </Chip>
            ))}
          </div>
          <div className="flex-1" />
          <a
            href={`https://wa.me/${phone}?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-border-soft bg-surface px-4 text-sm font-semibold whitespace-nowrap transition-colors hover:border-ink"
          >
            <MessageCircle className="size-4" />
            {sale.customerName ? t('whatsappTo', { name: sale.customerName.split(' ')[0] ?? '' }) : t('whatsapp')}
          </a>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="size-4" />
            {t('print')}
          </Button>
        </div>
      </div>

      <article
        className={cn(
          'mx-auto w-full bg-white text-black shadow-sm print:shadow-none',
          format === '80mm'
            ? 'max-w-[80mm] rounded-md p-[4mm] font-mono text-[11px] leading-snug print:p-0'
            : 'max-w-[190mm] rounded-2xl p-10 text-[14px] print:rounded-none print:p-0',
        )}
      >
        <header className={cn('flex flex-col items-center gap-0.5 text-center', format === 'a4' && 'items-start text-left')}>
          <h1 className={cn('font-bold', format === '80mm' ? 'text-[14px]' : 'text-2xl')}>{receipt.business.name}</h1>
          {receipt.business.taxId && <p>{t('taxId', { taxId: receipt.business.taxId })}</p>}
          <p>
            {receipt.branch.name}
            {receipt.branch.address ? ` · ${receipt.branch.address}` : ''}
          </p>
          <p>{[receipt.branch.city, receipt.branch.phone ?? receipt.branch.whatsapp].filter(Boolean).join(' · ')}</p>
        </header>

        <Divider format={format} />
        <div className="flex flex-col gap-0.5">
          <p className="font-bold">{t('number', { number: sale.number })}</p>
          <p>{dateTime(sale.soldAt)}</p>
          <p>{t('cashier', { name: sale.cashierName, register: sale.cashRegisterName })}</p>
          {sale.customerName && <p>{t('customer', { name: sale.customerName })}</p>}
          {sale.status === 'cancelled' && <p className="font-bold">{t('cancelled')}</p>}
        </div>
        <Divider format={format} />

        <table className="w-full border-collapse">
          <tbody>
            {sale.lines.map((line) => (
              <tr key={line.id} className="align-top">
                <td className="py-0.5 pr-2">
                  {line.quantity} × {line.productName}
                  {line.variantLabel && <span className="block opacity-80">{line.variantLabel}</span>}
                  {line.quantity > 1 && <span className="block opacity-80">{t('each', { price: formatMoney(line.unitPrice) })}</span>}
                </td>
                <td className="py-0.5 text-right whitespace-nowrap">{formatMoney(line.unitPrice * line.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Divider format={format} />
        <dl className="flex flex-col gap-0.5">
          {sale.discount > 0 && <Line label={t('subtotal')} value={formatMoney(sale.subtotal)} />}
          {sale.discount > 0 && <Line label={t('discount')} value={`−${formatMoney(sale.discount)}`} />}
          <Line label={t('total')} value={formatMoney(sale.total)} strong />
          {sale.payments.map((payment) => (
            <Line
              key={payment.id}
              label={payment.reference ? `${payment.name} (${payment.reference})` : payment.name}
              value={formatMoney(payment.tendered ?? payment.amount)}
            />
          ))}
          {sale.payments.some((payment) => changeOf(payment) > 0) && (
            <Line label={t('change')} value={formatMoney(sale.payments.reduce((sum, payment) => sum + changeOf(payment), 0))} />
          )}
          {sale.refunded > 0 && <Line label={t('refunded')} value={`−${formatMoney(sale.refunded)}`} />}
        </dl>
        <Divider format={format} />
        <footer className="flex flex-col items-center gap-0.5 text-center">
          <p className="font-bold">{t('thanks')}</p>
          <p className="opacity-80">{t('notInvoice')}</p>
        </footer>
      </article>
    </div>
  );
}

function Divider({ format }: { format: Format }) {
  return <hr className={cn('my-2 border-0 border-t border-black', format === '80mm' && 'border-dashed')} />;
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-3', strong && 'text-[1.2em] font-bold')}>
      <dt>{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  );
}

/** Plain-text receipt for WhatsApp (bold with asterisks). */
function useWhatsAppText(receipt: SaleReceipt): string {
  const t = useTranslations('panel.sales.receipt');
  const dateTime = useDateTime();
  const { sale } = receipt;
  return [
    `*${receipt.business.name}* · ${receipt.branch.name}`,
    `${t('number', { number: sale.number })} · ${dateTime(sale.soldAt)}`,
    '',
    ...sale.lines.map(
      (line) =>
        `${line.quantity} × ${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}: ${formatMoney(line.total)}`,
    ),
    '',
    ...(sale.discount > 0 ? [`${t('discount')}: −${formatMoney(sale.discount)}`] : []),
    `*${t('total')}: ${formatMoney(sale.total)}*`,
    `${t('paidWith')}: ${sale.payments.map((payment) => `${payment.name} ${formatMoney(payment.amount)}`).join(', ')}`,
    '',
    t('thanks'),
  ].join('\n');
}

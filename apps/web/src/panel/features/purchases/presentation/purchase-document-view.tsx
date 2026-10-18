'use client';

import { Button, buttonClasses, formatMoney } from '@cumavi-pos/ui';
import { ArrowLeft, MessageCircle, Printer } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { useBusinessProfile } from '@/panel/features/settings/presentation/use-settings';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { lineNet, type PurchaseOrder } from '../domain/purchase';
import { supplierWhatsApp } from '../domain/supplier';
import { usePurchaseOrder, useSuppliers } from './use-purchases';

const longDate = (value: string) =>
  new Date(`${value}T12:00:00Z`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' });

/** Text of the order for the supplier's WhatsApp: what, how many, where and when. */
export function usePurchaseMessage(order: PurchaseOrder): string {
  const t = useTranslations('panel.purchases.document');
  const { business } = useActiveBusiness();
  const branches = useBranches();
  const branch = branches.data?.find((candidate) => candidate.id === order.branchId);
  const lines = order.lines
    .map((line) => `• ${line.quantity} × ${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}`)
    .join('\n');
  return [
    t('message.greeting', { business: business.name, number: order.number }),
    lines,
    t('message.total', { total: formatMoney(order.total) }),
    branch ? t('message.deliver', { place: [branch.name, branch.address].filter(Boolean).join(', ') }) : null,
    order.expectedDate ? t('message.expected', { date: longDate(order.expectedDate) }) : null,
    t('message.thanks'),
  ]
    .filter(Boolean)
    .join('\n');
}

/** Orden de compra to print (A4) or to send by WhatsApp to the supplier. */
export function PurchaseDocumentView({ orderId }: { orderId: string }) {
  const order = usePurchaseOrder(orderId);
  return (
    <RequirePermission anyOf={['purchase.view']}>
      {order.isPending ? (
        <PageSkeleton blocks={1} />
      ) : order.isError ? (
        <LoadError error={order.error} onRetry={() => order.refetch()} />
      ) : (
        <PurchaseDocument order={order.data} />
      )}
    </RequirePermission>
  );
}

function PurchaseDocument({ order }: { order: PurchaseOrder }) {
  const t = useTranslations('panel.purchases.document');
  const statuses = useTranslations('panel.purchases.statuses');
  const { business } = useActiveBusiness();
  const profile = useBusinessProfile();
  const branches = useBranches();
  const suppliers = useSuppliers({ includeInactive: true });
  const dateTime = useDateTime();
  const message = usePurchaseMessage(order);
  const branch = branches.data?.find((candidate) => candidate.id === order.branchId);
  const supplier = suppliers.data?.find((candidate) => candidate.id === order.supplierId);
  const whatsapp = supplierWhatsApp({ phone: order.supplierPhone });

  return (
    <div className="flex flex-col gap-5">
      {/* Page size of the printout; inline styles are allowed by the panel's CSP. */}
      <style>{'@page { size: A4; margin: 15mm; }'}</style>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link
          href={`/panel/${business.slug}/compras/${order.id}/`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back', { number: order.number })}
        </Link>
        <div className="flex-1" />
        {whatsapp && order.status !== 'draft' && order.status !== 'cancelled' && (
          <a href={whatsappLink(whatsapp, message)} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
            <MessageCircle className="size-4" />
            {t('whatsapp')}
          </a>
        )}
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" />
          {t('print')}
        </Button>
      </div>

      <article className="mx-auto w-full max-w-[190mm] rounded-2xl bg-white p-10 text-[14px] text-black shadow-sm print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex flex-col gap-0.5">
            <h1 className="text-2xl font-bold">{business.name}</h1>
            {profile.data?.taxId && <p>{t('taxId', { taxId: profile.data.taxId })}</p>}
            {profile.data?.city && <p>{profile.data.city}</p>}
          </div>
          <div className="flex flex-col gap-0.5 text-right">
            <p className="text-xl font-bold">{t('title', { number: order.number })}</p>
            <p>{dateTime(order.confirmedAt ?? order.createdAt, { withTime: false })}</p>
            {order.status === 'draft' || order.status === 'cancelled' ? <p className="font-bold uppercase">{statuses(order.status)}</p> : null}
          </div>
        </header>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <section className="flex flex-col gap-0.5">
            <h2 className="mb-1 text-[12px] font-bold tracking-wide uppercase opacity-70">{t('supplier')}</h2>
            <p className="font-bold">{order.supplierName}</p>
            {supplier?.taxId && <p>{t('taxId', { taxId: supplier.taxId })}</p>}
            {supplier?.contactName && <p>{supplier.contactName}</p>}
            {order.supplierPhone && <p>{formatPhone(order.supplierPhone)}</p>}
            {supplier?.email && <p>{supplier.email}</p>}
          </section>
          <section className="flex flex-col gap-0.5">
            <h2 className="mb-1 text-[12px] font-bold tracking-wide uppercase opacity-70">{t('deliverTo')}</h2>
            <p className="font-bold">{branch?.name ?? ''}</p>
            {branch?.address && <p>{branch.address}</p>}
            {branch?.phone && <p>{formatPhone(branch.phone)}</p>}
            {order.expectedDate && <p>{t('expected', { date: longDate(order.expectedDate) })}</p>}
            {order.dueDate && <p>{t('due', { date: longDate(order.dueDate) })}</p>}
          </section>
        </div>

        <table className="mt-8 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-black text-left text-[12px] uppercase">
              <th className="py-2 pr-2">#</th>
              <th className="py-2 pr-2">{t('columns.product')}</th>
              <th className="py-2 pr-2 text-right">{t('columns.quantity')}</th>
              <th className="py-2 pr-2 text-right">{t('columns.unitCost')}</th>
              <th className="py-2 pr-2 text-right">{t('columns.discount')}</th>
              <th className="py-2 text-right">{t('columns.total')}</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line, index) => (
              <tr key={line.id} className="border-b border-black/20 align-top">
                <td className="py-1.5 pr-2">{index + 1}</td>
                <td className="py-1.5 pr-2">
                  {line.productName}
                  {(line.variantLabel || line.sku) && (
                    <span className="block text-[12px] opacity-70">{[line.variantLabel, line.sku].filter(Boolean).join(' · ')}</span>
                  )}
                </td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{line.quantity}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{formatMoney(line.unitCost)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{line.discount ? formatMoney(line.discount) : '—'}</td>
                <td className="py-1.5 text-right tabular-nums">{formatMoney(lineNet(line))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 ml-auto flex w-64 flex-col gap-1">
          <DocumentLine label={t('subtotal')} value={formatMoney(order.subtotal)} />
          {order.discount > 0 && <DocumentLine label={t('discount')} value={`−${formatMoney(order.discount)}`} />}
          {order.tax > 0 && <DocumentLine label={t('tax')} value={formatMoney(order.tax)} />}
          <DocumentLine label={t('total')} value={formatMoney(order.total)} strong />
        </dl>

        {order.note && (
          <section className="mt-8">
            <h2 className="mb-1 text-[12px] font-bold tracking-wide uppercase opacity-70">{t('note')}</h2>
            <p className="whitespace-pre-line">{order.note}</p>
          </section>
        )}

        <footer className="mt-16 grid grid-cols-2 gap-10 text-center text-[12px]">
          <p className="border-t border-black pt-2">{t('signedBy', { name: order.confirmedBy ?? order.createdBy })}</p>
          <p className="border-t border-black pt-2">{t('receivedBy')}</p>
        </footer>
      </article>
    </div>
  );
}

function DocumentLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? 'flex justify-between border-t border-black pt-1 text-[16px] font-bold' : 'flex justify-between'}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

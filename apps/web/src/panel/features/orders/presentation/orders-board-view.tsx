'use client';

import { Button, Card, cn, EmptyState, formatMoney, PageHeader, StatusPill, Switch } from '@cumavi-pos/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Bike, ClipboardList, Clock, PackageCheck, Plus, Store } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { METHOD_ICONS } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { usesMockData } from '@/panel/shared/config';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { panelKeys } from '@/panel/shared/query-keys';
import { SectionTabs } from '@/panel/shared/section-tabs';
import { useErrorText } from '@/panel/shared/use-error-text';
import { simulateIncomingOrder } from '../data/mock-orders-repository';
import { LATE_MINUTES, nextStatus, OPEN_STATUSES, type OpenStatus, type OrderSummary, waitingMinutes } from '../domain/order';
import { useNewOrderAlerts } from './order-alerts';
import { useBoardOrders, useOrderMutations } from './use-orders';

/** Header of the Pedidos pages: Tablero | Historial. */
export function OrdersLayout({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const t = useTranslations('panel.orders');
  const { business, branch } = useActiveBusiness();
  const base = `/panel/${business.slug}/pedidos/`;
  return (
    <>
      <PageHeader
        title={t('title')}
        description={branch ? t('description', { branch: branch.name }) : undefined}
        actions={actions}
      />
      <SectionTabs
        label={t('tabsLabel')}
        tabs={[
          { key: 'board', href: base, label: t('tabs.board') },
          { key: 'history', href: `${base}historial/`, label: t('tabs.history') },
        ]}
      />
      {children}
    </>
  );
}

const COLUMN_ICONS: Record<OpenStatus, typeof Bell> = { new: Bell, confirmed: Clock, ready: PackageCheck };

/** Pedidos → Tablero (N7): new, confirmed and ready orders of the active branch, live. */
export function OrdersBoardView() {
  const t = useTranslations('panel.orders');
  const orders = useBoardOrders();
  const alerts = useNewOrderAlerts(orders.data?.items);
  const items = orders.data?.items ?? [];

  return (
    <RequirePermission anyOf={['order.view']}>
      <OrdersLayout
        actions={
          <>
            <Switch
              className="items-center"
              checked={alerts.sound}
              onCheckedChange={alerts.setSound}
              label={<span className="text-sm">{t('alerts.sound')}</span>}
            />
            {alerts.permission === 'default' && (
              <Button size="sm" variant="secondary" onClick={alerts.askPermission}>
                <Bell className="size-4" />
                {t('alerts.enable')}
              </Button>
            )}
            {alerts.permission === 'denied' && (
              <span className="inline-flex items-center gap-1 text-[13px] text-secondary" title={t('alerts.deniedHint')}>
                <BellOff className="size-4" />
                {t('alerts.denied')}
              </span>
            )}
            {usesMockData('orders') && <SimulateButton />}
          </>
        }
      >
        {orders.isPending ? (
          <PageSkeleton blocks={2} />
        ) : orders.isError ? (
          <LoadError error={orders.error} onRetry={() => orders.refetch()} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {OPEN_STATUSES.map((status) => {
              const column = items.filter((order) => order.status === status);
              const Icon = COLUMN_ICONS[status];
              return (
                <section
                  key={status}
                  aria-labelledby={`column-${status}`}
                  className="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface-muted/70 p-3"
                >
                  <h2 id={`column-${status}`} className="flex items-center gap-2 px-1 pt-1 font-bold">
                    <Icon className="size-4" />
                    {t(`columns.${status}`)}
                    <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-sm tabular-nums">{column.length}</span>
                  </h2>
                  {column.length === 0 ? (
                    <p className="px-1 pb-2 text-sm text-secondary">{t(`columnsEmpty.${status}`)}</p>
                  ) : (
                    column
                      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                      .map((order) => <OrderCard key={order.id} order={order} />)
                  )}
                </section>
              );
            })}
          </div>
        )}
        {!orders.isPending && !orders.isError && items.length === 0 && (
          <EmptyState className="mt-4" dashed icon={<ClipboardList className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
        )}
      </OrdersLayout>
    </RequirePermission>
  );
}

function OrderCard({ order }: { order: OrderSummary }) {
  const t = useTranslations('panel.orders');
  const errorText = useErrorText();
  const { business, can } = useActiveBusiness();
  const { setStatus } = useOrderMutations();
  const next = nextStatus(order.status);
  const minutes = waitingMinutes(order);
  const late = order.status === 'new' && minutes >= LATE_MINUTES;
  const MethodIcon = METHOD_ICONS[order.paymentMethod.type];

  async function advance() {
    if (!next) return;
    try {
      await setStatus.mutateAsync({ id: order.id, to: next });
      toast.success(t(`moved.${next}`, { number: order.number }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card className={cn('flex flex-col gap-3 p-4 sm:p-4', late && 'border-warning')}>
      <Link href={`/panel/${business.slug}/pedidos/${order.id}/`} className="flex flex-col gap-2">
        <span className="flex items-center justify-between gap-2">
          <span className="text-lg font-bold">#{order.number}</span>
          <span className={cn('text-[13px]', late ? 'font-semibold text-warning-text' : 'text-secondary')}>
            {minutes < 1
              ? t('justNow')
              : minutes < 60
                ? t('minutes', { count: minutes })
                : minutes < 24 * 60
                  ? t('hours', { count: Math.floor(minutes / 60) })
                  : t('days', { count: Math.floor(minutes / (24 * 60)) })}
          </span>
        </span>
        <span className="font-semibold">{order.customer.name}</span>
        <span className="flex flex-wrap gap-1.5">
          <StatusPill tone={order.fulfillment === 'delivery' ? 'info' : 'neutral'}>
            {order.fulfillment === 'delivery' ? <Bike className="size-3.5" /> : <Store className="size-3.5" />}
            {t(`fulfillment.${order.fulfillment}`)}
          </StatusPill>
          {order.source === 'whatsapp_import' && <StatusPill tone="neutral">{t('fromWhatsapp')}</StatusPill>}
        </span>
        <ul className="text-[13px] text-secondary">
          {order.firstLines.map((line) => (
            <li key={line} className="truncate">
              {line}
            </li>
          ))}
          {order.units > order.firstLines.length && order.firstLines.length === 3 && <li>…</li>}
        </ul>
        <span className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] text-secondary">
            <MethodIcon className="size-4" />
            {order.paymentMethod.name}
          </span>
          <span className="font-bold tabular-nums">{formatMoney(order.total)}</span>
        </span>
      </Link>
      {order.status === 'ready' ? (
        <p className="rounded-xl bg-success-surface px-3 py-2 text-[13px] font-semibold text-success-text">{t('chargeInPos')}</p>
      ) : (
        can('order.manage') &&
        next && (
          <Button size="sm" loading={setStatus.isPending} onClick={advance}>
            {t(`actions.${next}`)}
          </Button>
        )
      )}
    </Card>
  );
}

/** Demo data only: places an order in the active branch so the board can be watched reacting. */
function SimulateButton() {
  const t = useTranslations('panel.orders');
  const queryClient = useQueryClient();
  const { business, branch } = useActiveBusiness();
  if (!branch) return null;
  return (
    <Button
      size="sm"
      variant="ghost"
      title={t('simulateHint')}
      onClick={() => {
        simulateIncomingOrder(business.id, branch.id);
        void queryClient.invalidateQueries({ queryKey: panelKeys.orders(business.id) });
      }}
    >
      <Plus className="size-4" />
      {t('simulate')}
    </Button>
  );
}

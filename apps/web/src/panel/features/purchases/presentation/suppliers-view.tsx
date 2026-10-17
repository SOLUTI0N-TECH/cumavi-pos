'use client';

import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  formatMoney,
  SearchField,
  StatusPill,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Ban, ClipboardList, MessageCircle, MoreHorizontal, Pencil, Plus, RotateCcw, Truck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import { type Supplier, supplierWhatsApp } from '../domain/supplier';
import { PurchasesLayout } from './purchases-layout';
import { SupplierDialog } from './supplier-dialog';
import { useSupplierMutations, useSuppliers } from './use-purchases';

/** Compras → Proveedores (N9, COM-R9): who the business buys from and what it owes them. */
export function SuppliersView() {
  const t = useTranslations('panel.purchases.suppliers');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business, can } = useActiveBusiness();
  const params = useListParams();
  const showInactive = params.get('inactivos') === '1';
  const suppliers = useSuppliers({ includeInactive: true });
  const { update } = useSupplierMutations();
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [toggling, setToggling] = useState<Supplier | null>(null);
  const manage = can('supplier.manage');
  const needle = normalizeText(params.q);
  const all = suppliers.data ?? [];
  const inactive = all.filter((supplier) => !supplier.isActive).length;
  const visible = all
    .filter((supplier) => showInactive || supplier.isActive)
    .filter(
      (supplier) =>
        !needle ||
        [supplier.name, supplier.taxId, supplier.contactName, supplier.phone].some(
          (value) => value && normalizeText(value).includes(needle),
        ),
    );

  return (
    <RequirePermission anyOf={['purchase.view', 'supplier.manage']}>
      <PurchasesLayout description={t('description')}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
          <SearchField
            value={params.searchText}
            onValueChange={params.setSearchText}
            label={t('searchLabel')}
            placeholder={t('searchPlaceholder')}
            clearLabel={common('clearSearch')}
            className="md:flex-1"
          />
          {inactive > 0 && (
            <Switch
              checked={showInactive}
              onCheckedChange={(checked) => params.setFilters({ inactivos: checked ? '1' : undefined })}
              label={t('showInactive', { count: inactive })}
            />
          )}
          {manage && (
            <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>
              <Plus className="size-4" />
              {t('new')}
            </Button>
          )}
        </div>

        {suppliers.isPending ? (
          <PageSkeleton blocks={2} />
        ) : suppliers.isError ? (
          <LoadError error={suppliers.error} onRetry={() => suppliers.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Truck className="size-7" />}
            title={needle ? t('emptyFiltered') : t('emptyTitle')}
            message={needle ? '' : t('emptyMessage')}
            action={
              !needle && manage ? (
                <Button onClick={() => setEditing('new')}>
                  <Plus className="size-4" />
                  {t('new')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.name')}</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">{t('columns.contact')}</TableHeaderCell>
                <TableHeaderCell className="hidden text-right sm:table-cell">{t('columns.orders')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.due')}</TableHeaderCell>
                <TableHeaderCell className="w-12">
                  <span className="sr-only">{t('columns.actions')}</span>
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {visible.map((supplier) => (
                <SupplierRow
                  key={supplier.id}
                  supplier={supplier}
                  onEdit={() => setEditing(supplier)}
                  onToggle={() => setToggling(supplier)}
                  onNewOrder={() => router.push(`/panel/${business.slug}/compras/nueva/?proveedor=${supplier.id}`)}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </PurchasesLayout>

      {editing && <SupplierDialog supplier={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {toggling && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setToggling(null)}
          title={t(toggling.isActive ? 'deactivateTitle' : 'reactivateTitle', { name: toggling.name })}
          message={t(toggling.isActive ? 'deactivateMessage' : 'reactivateMessage')}
          confirmLabel={t(toggling.isActive ? 'deactivate' : 'reactivate')}
          cancelLabel={common('cancel')}
          closeLabel={common('close')}
          tone={toggling.isActive ? 'danger' : undefined}
          errorText={errorText}
          onConfirm={async () => {
            await update.mutateAsync({ id: toggling.id, patch: { isActive: !toggling.isActive } });
            toast.success(t(toggling.isActive ? 'deactivated' : 'reactivated', { name: toggling.name }));
          }}
        />
      )}
    </RequirePermission>
  );
}

function SupplierRow({
  supplier,
  onEdit,
  onToggle,
  onNewOrder,
}: {
  supplier: Supplier;
  onEdit: () => void;
  onToggle: () => void;
  onNewOrder: () => void;
}) {
  const t = useTranslations('panel.purchases.suppliers');
  const { business, can } = useActiveBusiness();
  const whatsapp = supplierWhatsApp(supplier);
  const base = `/panel/${business.slug}/compras/`;

  return (
    <TableRow>
      <TableCell>
        <span className="flex flex-wrap items-center gap-2 font-semibold">
          {supplier.name}
          {!supplier.isActive && <StatusPill tone="neutral" className="px-2 py-0 text-xs">{t('inactive')}</StatusPill>}
        </span>
        <span className="block text-[13px] text-secondary">
          {[supplier.taxId && t('taxId', { number: supplier.taxId }), supplier.note].filter(Boolean).join(' · ')}
        </span>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <span className="block">{supplier.contactName ?? '—'}</span>
        {supplier.phone &&
          (whatsapp ? (
            <a
              href={whatsappLink(whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('whatsapp', { name: supplier.name })}
              className="inline-flex items-center gap-1.5 text-[13px] hover:underline"
            >
              <MessageCircle className="size-4 text-success-text" />
              {formatPhone(supplier.phone)}
            </a>
          ) : (
            <span className="text-[13px] text-secondary">{supplier.phone}</span>
          ))}
      </TableCell>
      <TableCell className="hidden text-right tabular-nums sm:table-cell">
        {supplier.orderCount > 0 ? (
          <Link href={`${base}?proveedor=${supplier.id}`} className="font-semibold text-primary hover:underline">
            {supplier.orderCount}
          </Link>
        ) : (
          0
        )}
      </TableCell>
      <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
        {supplier.due > 0 ? (
          <Link href={`${base}por-pagar/?proveedor=${supplier.id}`} className="hover:underline">
            {formatMoney(supplier.due)}
          </Link>
        ) : (
          <span className="font-normal text-secondary">—</span>
        )}
      </TableCell>
      <TableCell>
        {(can('supplier.manage') || can('purchase.create')) && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t('actions', { name: supplier.name })}
              className="flex size-9 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
            >
              <MoreHorizontal className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {can('purchase.create') && supplier.isActive && (
                <DropdownMenuItem onSelect={onNewOrder}>
                  <ClipboardList className="size-4" />
                  {t('newOrder')}
                </DropdownMenuItem>
              )}
              {can('supplier.manage') && (
                <>
                  <DropdownMenuItem onSelect={onEdit}>
                    <Pencil className="size-4" />
                    {t('edit')}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive={supplier.isActive} onSelect={onToggle}>
                    {supplier.isActive ? <Ban className="size-4" /> : <RotateCcw className="size-4" />}
                    {t(supplier.isActive ? 'deactivate' : 'reactivate')}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </TableCell>
    </TableRow>
  );
}

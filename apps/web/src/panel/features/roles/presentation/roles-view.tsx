'use client';

import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Check, Info, Minus, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Fragment, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import {
  isBranchScoped,
  type Permission,
  SENSITIVE_PERMISSIONS,
} from '@/panel/features/session/domain/permission-catalog';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { deleteBlocker, permissionGroups, type Role } from '../domain/role';
import { useRoleMutations, useRoles } from './use-roles';

/** Configuración → Roles y permisos: the roles, their members and the matrix; editable with role.manage (N8). */
export function RolesView() {
  const t = useTranslations('panel.roles');
  const common = useTranslations('panel.common');
  const errors = useTranslations('errors');
  const errorText = useErrorText();
  const { business, can } = useActiveBusiness();
  const roles = useRoles();
  const { remove } = useRoleMutations();
  const [deleting, setDeleting] = useState<Role | null>(null);
  const manage = can('role.manage');
  const base = `/panel/${business.slug}/configuracion/roles/`;

  return (
    <RequirePermission anyOf={['member.view', 'role.manage']}>
      {roles.isPending ? (
        <PageSkeleton blocks={2} />
      ) : roles.isError ? (
        <LoadError error={roles.error} onRetry={() => roles.refetch()} />
      ) : roles.data.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="size-7" />} title={t('emptyTitle')} message={t('description')} />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-[15px] text-secondary">{t('description')}</p>
            {manage && (
              <Link href={`${base}nuevo/`} className={buttonClasses('primary', 'sm')}>
                <Plus className="size-4" />
                {t('new')}
              </Link>
            )}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {roles.data.map((role) => (
              <li key={role.id}>
                <Card className="flex h-full flex-col gap-2 p-4 sm:p-5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-bold">{role.name}</span>
                    {role.isSystem && <StatusPill tone="neutral">{t('template')}</StatusPill>}
                  </span>
                  {role.description && <span className="text-[13px] text-secondary">{role.description}</span>}
                  <span className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <span className="text-[13px] font-semibold text-ink-soft">{t('members', { count: role.memberCount })}</span>
                    {manage && (
                      <span className="flex gap-1">
                        <Link
                          href={`${base}${role.id}/`}
                          aria-label={t('edit', { name: role.name })}
                          title={t('edit', { name: role.name })}
                          className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
                        >
                          <Pencil className="size-4" />
                        </Link>
                        {!role.isSystem && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={t('delete', { name: role.name })}
                            title={deleteBlocker(role) ? errors(deleteBlocker(role)!) : t('delete', { name: role.name })}
                            disabled={Boolean(deleteBlocker(role))}
                            onClick={() => setDeleting(role)}
                            className="size-8 px-0 disabled:opacity-30"
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </span>
                    )}
                  </span>
                </Card>
              </li>
            ))}
          </ul>
          <PermissionMatrix roles={roles.data} />
          <p className="flex items-start gap-2 text-[13px] text-secondary">
            <Info className="mt-0.5 size-4 shrink-0" />
            {t('ownerNote')}
          </p>
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          title={t('deleteTitle', { name: deleting.name })}
          message={t('deleteMessage')}
          confirmLabel={t('deleteConfirm')}
          cancelLabel={common('cancel')}
          closeLabel={common('close')}
          tone="danger"
          errorText={errorText}
          onConfirm={async () => {
            await remove.mutateAsync(deleting.id);
            toast.success(t('deleted', { name: deleting.name }));
          }}
        />
      )}
    </RequirePermission>
  );
}

function PermissionMatrix({ roles }: { roles: Role[] }) {
  const t = useTranslations('panel.roles');
  const permissions = useTranslations('panel.permissions');
  const granted = useMemo(() => roles.map((role) => new Set(role.permissionKeys)), [roles]);
  type LabelKey = Parameters<typeof permissions>[0];

  return (
    <section aria-label={t('matrixTitle')}>
      <CardHeader title={t('matrixTitle')} className="mb-3" />
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell className="min-w-64">{t('permission')}</TableHeaderCell>
            {roles.map((role) => (
              <TableHeaderCell key={role.id} className="text-center">
                {role.name}
              </TableHeaderCell>
            ))}
          </tr>
        </TableHead>
        <TableBody>
          {permissionGroups().map((group) => (
            <Fragment key={group.module}>
              <tr className="bg-background">
                <th
                  scope="colgroup"
                  colSpan={roles.length + 1}
                  className="px-4 py-2 text-left text-xs font-bold tracking-wide text-secondary uppercase"
                >
                  {permissions(`modules.${group.module}`)}
                </th>
              </tr>
              {group.permissions.map((permission: Permission) => (
                <TableRow key={permission}>
                  <TableCell>
                    <span className="flex flex-wrap items-center gap-2">
                      {permissions(`labels.${permission}` as LabelKey)}
                      {isBranchScoped(permission) && (
                        <StatusPill tone="info" className="px-2 py-0 text-xs">
                          {t('branchScope')}
                        </StatusPill>
                      )}
                      {SENSITIVE_PERMISSIONS.has(permission) && (
                        <span title={t('sensitiveHint')}>
                          <StatusPill tone="warning" className="px-2 py-0 text-xs">
                            {t('sensitive')}
                          </StatusPill>
                        </span>
                      )}
                    </span>
                  </TableCell>
                  {roles.map((role, index) => (
                    <TableCell key={role.id} className="text-center">
                      {granted[index]!.has(permission) ? (
                        <Check aria-label={t('allowed')} className="mx-auto size-5 text-success" />
                      ) : (
                        <Minus aria-label={t('denied')} className="mx-auto size-4 text-placeholder" />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

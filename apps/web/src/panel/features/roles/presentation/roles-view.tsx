'use client';

import {
  Card,
  CardHeader,
  EmptyState,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { useQuery } from '@tanstack/react-query';
import { Check, Info, Minus, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import {
  isBranchScoped,
  type Permission,
  SENSITIVE_PERMISSIONS,
} from '@/panel/features/session/domain/permission-catalog';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { panelKeys } from '@/panel/shared/query-keys';
import { rolesRepository } from '../data';
import { permissionGroups, type Role } from '../domain/role';

/** Configuración → Roles y permisos: read-only in N1 (editing comes with N8). */
export function RolesView() {
  const t = useTranslations('panel.roles');
  const { api, business } = useActiveBusiness();
  const repository = useMemo(() => rolesRepository(api, business.id), [api, business.id]);
  const roles = useQuery({ queryKey: panelKeys.roles(business.id), queryFn: () => repository.list() });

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
          <p className="text-[15px] text-secondary">{t('description')}</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {roles.data.map((role) => (
              <li key={role.id}>
                <Card className="flex h-full flex-col gap-2 p-4 sm:p-5">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-bold">{role.name}</span>
                    {role.isSystem && <StatusPill tone="neutral">{t('template')}</StatusPill>}
                  </span>
                  {role.description && <span className="text-[13px] text-secondary">{role.description}</span>}
                  <span className="mt-auto text-[13px] font-semibold text-ink-soft">
                    {t('members', { count: role.memberCount })}
                  </span>
                </Card>
              </li>
            ))}
          </ul>
          <PermissionMatrix roles={roles.data} />
          <p className="flex items-start gap-2 text-[13px] text-secondary">
            <Info className="mt-0.5 size-4 shrink-0" />
            {t('ownerNote')} {t('editingSoon')}
          </p>
        </div>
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

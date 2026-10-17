'use client';

import { Button, buttonClasses, Card, CardHeader, EmptyState, Field, fieldMessageId, Select, StatusPill, Textarea } from '@cumavi-pos/ui';
import { ArrowLeft, ShieldX } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { isBranchScoped, type Permission, SENSITIVE_PERMISSIONS } from '@/panel/features/session/domain/permission-catalog';
import { TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { permissionGroups, type Role, roleProblem, sortPermissions } from '../domain/role';
import { useRoleMutations, useRoles } from './use-roles';

/** Nuevo rol (optionally copied from another) or the editor of a role (ROL-R5: templates can be edited). */
export function RoleEditorView({ roleId }: { roleId: string | null }) {
  const t = useTranslations('panel.roles.editor');
  const { business } = useActiveBusiness();
  const roles = useRoles();
  const params = useSearchParams();
  const base = `/panel/${business.slug}/configuracion/roles/`;

  if (roles.isPending) return <PageSkeleton />;
  if (roles.isError) return <LoadError error={roles.error} onRetry={() => roles.refetch()} />;
  const role = roleId ? roles.data.find((candidate) => candidate.id === roleId) : null;
  if (roleId && !role) {
    return (
      <EmptyState
        icon={<ShieldX className="size-7" />}
        title={t('notFoundTitle')}
        message={t('notFoundMessage')}
        action={
          <Link href={base} className={buttonClasses('secondary')}>
            {t('back')}
          </Link>
        }
      />
    );
  }
  const source = roles.data.find((candidate) => candidate.id === params.get('desde'));
  return (
    <RequirePermission anyOf={['role.manage']}>
      <RoleEditor key={role?.id ?? 'new'} role={role ?? null} roles={roles.data} initialSource={source ?? null} />
    </RequirePermission>
  );
}

function RoleEditor({ role, roles, initialSource }: { role: Role | null; roles: Role[]; initialSource: Role | null }) {
  const t = useTranslations('panel.roles.editor');
  const roleTexts = useTranslations('panel.roles');
  const permissions = useTranslations('panel.permissions');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const router = useRouter();
  const { business } = useActiveBusiness();
  const { create, update } = useRoleMutations();
  const base = `/panel/${business.slug}/configuracion/roles/`;
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [granted, setGranted] = useState<Set<string>>(() => new Set((role ?? initialSource)?.permissionKeys ?? []));
  const [submitted, setSubmitted] = useState(false);
  const input = { name, description: description.trim() || null, permissionKeys: sortPermissions(granted) };
  const problem = roleProblem(roles, input, role?.id);
  type LabelKey = Parameters<typeof permissions>[0];

  const toggle = (keys: Permission[], on: boolean) =>
    setGranted((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  async function save() {
    setSubmitted(true);
    if (problem) return;
    try {
      if (role) {
        await update.mutateAsync({ id: role.id, patch: input });
        toast.success(t('saved', { name: input.name.trim() }));
      } else {
        await create.mutateAsync(input);
        toast.success(t('created', { name: input.name.trim() }));
      }
      router.push(base);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-col gap-1">
        <Link href={base} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold tracking-tight">{role ? t('editTitle', { name: role.name }) : t('newTitle')}</h2>
          {role?.isSystem && <StatusPill tone="neutral">{roleTexts('template')}</StatusPill>}
        </div>
        {role && <p className="text-[15px] text-secondary">{t('membersNote', { count: role.memberCount })}</p>}
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            id="role-name"
            label={t('name')}
            maxLength={40}
            value={name}
            error={submitted && (problem === 'roleNameInvalid' || problem === 'roleNameTaken') ? problem : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          {!role && (
            <Field htmlFor="role-source" label={t('copyFrom')} hint={t('copyFromHint')}>
              <Select
                id="role-source"
                defaultValue={initialSource?.id ?? ''}
                onChange={(event) =>
                  setGranted(new Set(roles.find((candidate) => candidate.id === event.target.value)?.permissionKeys ?? []))
                }
              >
                <option value="">{t('blank')}</option>
                {roles.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field htmlFor="role-description" label={t('description')} hint={t('descriptionHint')} className="md:col-span-2">
            <Textarea
              id="role-description"
              rows={2}
              maxLength={200}
              value={description}
              aria-describedby={fieldMessageId('role-description')}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title={t('permissionsTitle', { count: granted.size })} description={t('permissionsHint')} />
        {submitted && problem === 'rolePermissionsRequired' && (
          <p role="alert" className="mb-3 text-[13px] text-error-text">
            {validationText(problem)}
          </p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {permissionGroups().map((group) => {
            const all = group.permissions.every((permission) => granted.has(permission));
            const some = group.permissions.some((permission) => granted.has(permission));
            return (
              <fieldset key={group.module} className="rounded-xl border border-divider p-4">
                <legend className="sr-only">{permissions(`modules.${group.module}`)}</legend>
                <label className="mb-3 flex items-center gap-3 border-b border-divider-soft pb-3 font-bold">
                  <input
                    type="checkbox"
                    className="size-4 accent-ink"
                    checked={all}
                    ref={(element) => {
                      if (element) element.indeterminate = some && !all;
                    }}
                    onChange={(event) => toggle(group.permissions, event.target.checked)}
                  />
                  {permissions(`modules.${group.module}`)}
                </label>
                <ul className="flex flex-col gap-2.5">
                  {group.permissions.map((permission) => (
                    <li key={permission}>
                      <label className="flex items-start gap-3 text-[15px]">
                        <input
                          type="checkbox"
                          className="mt-1 size-4 shrink-0 accent-ink"
                          checked={granted.has(permission)}
                          onChange={(event) => toggle([permission], event.target.checked)}
                        />
                        <span className="flex flex-wrap items-center gap-2">
                          {permissions(`labels.${permission}` as LabelKey)}
                          {isBranchScoped(permission) && (
                            <StatusPill tone="info" className="px-2 py-0 text-xs">
                              {roleTexts('branchScope')}
                            </StatusPill>
                          )}
                          {SENSITIVE_PERMISSIONS.has(permission) && (
                            <StatusPill tone="warning" className="px-2 py-0 text-xs">
                              {roleTexts('sensitive')}
                            </StatusPill>
                          )}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            );
          })}
        </div>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-[1280px] items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {role && role.memberCount > 0 && <span className="mr-auto text-sm text-secondary">{t('appliesTo', { count: role.memberCount })}</span>}
          <Link href={base} className="text-sm font-semibold text-secondary hover:text-primary">
            {common('cancel')}
          </Link>
          <Button loading={create.isPending || update.isPending} onClick={save}>
            {role ? common('save') : t('create')}
          </Button>
        </div>
      </div>
    </div>
  );
}

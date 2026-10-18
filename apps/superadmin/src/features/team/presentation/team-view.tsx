'use client';

import {
  Avatar,
  Button,
  Card,
  CardHeader,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Minus, MoreHorizontal, Pencil, Plus, ShieldCheck, UserMinus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, Fragment, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { PLATFORM_PERMISSIONS } from '@/features/session/domain/admin-session';
import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { ActionDialog } from '@/shared/action-dialog';
import { ListSkeleton, LoadError } from '@/shared/list-states';
import { formatPhone } from '@/shared/search';
import { useErrorText } from '@/shared/use-error-text';
import { useRelativeTime } from '@/shared/use-relative-time';
import { teamRepository } from '../data';
import { normalizeIdentifier, type PlatformRole, type TeamMember, teamChangeProblem } from '../domain/superadmin';

const KEY = ['admin', 'team'] as const;

function useTeam() {
  const { api } = useSession();
  const { user } = useSignedInSession();
  const repository = useMemo(() => teamRepository(api, { id: user.id, name: user.displayName }), [api, user.id, user.displayName]);
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: KEY }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
    ]);
  return {
    members: useQuery({ queryKey: [...KEY, 'members'], queryFn: () => repository.listMembers() }),
    roles: useQuery({ queryKey: [...KEY, 'roles'], queryFn: () => repository.listRoles() }),
    add: useMutation({
      mutationFn: (input: { identifier: string; roleId: string }) => repository.addMember(input),
      onSuccess: refresh,
    }),
    changeRole: useMutation({
      mutationFn: ({ userId, roleId }: { userId: string; roleId: string }) => repository.changeRole(userId, roleId),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (userId: string) => repository.removeMember(userId), onSuccess: refresh }),
  };
}

/** /equipo (A2): who of Cumavi can enter the superadmin and with which role. */
export function TeamView() {
  const t = useTranslations('team');
  const team = useTeam();
  const { user } = useSignedInSession();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [removing, setRemoving] = useState<TeamMember | null>(null);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Button size="sm" onClick={() => setAdding(true)} disabled={!team.roles.data}>
            <Plus className="size-4" />
            {t('add')}
          </Button>
        }
      />
      {team.members.isPending || team.roles.isPending ? (
        <ListSkeleton rows={3} />
      ) : team.members.isError ? (
        <LoadError error={team.members.error} onRetry={() => team.members.refetch()} />
      ) : team.roles.isError ? (
        <LoadError error={team.roles.error} onRetry={() => team.roles.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          {team.members.data.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
          ) : (
            <MembersTable
              members={team.members.data}
              roles={team.roles.data}
              meId={user.id}
              onEdit={setEditing}
              onRemove={setRemoving}
            />
          )}
          <RolesMatrix roles={team.roles.data} />
        </div>
      )}
      {adding && team.roles.data && <AddDialog roles={team.roles.data} onClose={() => setAdding(false)} onAdd={team.add.mutateAsync} />}
      {editing && team.roles.data && (
        <RoleDialog
          member={editing}
          roles={team.roles.data}
          onClose={() => setEditing(null)}
          onSave={(roleId) => team.changeRole.mutateAsync({ userId: editing.userId, roleId })}
        />
      )}
      <ActionDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('removeTitle', { name: removing?.name ?? '' })}
        message={t('removeMessage')}
        confirmLabel={t('remove')}
        tone="danger"
        onConfirm={async () => {
          if (!removing) return;
          await team.remove.mutateAsync(removing.userId);
          toast.success(t('removed', { name: removing.name }));
        }}
      />
    </>
  );
}

function MembersTable({
  members,
  roles,
  meId,
  onEdit,
  onRemove,
}: {
  members: TeamMember[];
  roles: PlatformRole[];
  meId: string;
  onEdit: (member: TeamMember) => void;
  onRemove: (member: TeamMember) => void;
}) {
  const t = useTranslations('team');
  const errors = useTranslations('errors');
  const common = useTranslations('common');
  const relativeTime = useRelativeTime();

  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>{t('columns.person')}</TableHeaderCell>
          <TableHeaderCell>{t('columns.role')}</TableHeaderCell>
          <TableHeaderCell className="hidden md:table-cell">{t('columns.added')}</TableHeaderCell>
          <TableHeaderCell className="hidden md:table-cell">{t('columns.lastLogin')}</TableHeaderCell>
          <TableHeaderCell className="w-12">
            <span className="sr-only">{t('columns.actions')}</span>
          </TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {members.map((member) => {
          const removeProblem = teamChangeProblem(members, roles, { userId: member.userId, actorId: meId });
          return (
            <TableRow key={member.userId}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={member.name} size="sm" />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">
                      {member.name}
                      {member.userId === meId && <span className="ml-2 text-[13px] font-normal text-secondary">({t('you')})</span>}
                    </span>
                    <span className="truncate text-[13px] text-secondary">
                      {[formatPhone(member.phone), member.email].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-2">
                  {member.role.name}
                  {!member.isActive && <StatusPill tone="error">{t('inactive')}</StatusPill>}
                </span>
              </TableCell>
              <TableCell className="hidden text-[13px] text-secondary md:table-cell">
                {member.addedBy ? t('addedBy', { name: member.addedBy, when: relativeTime(member.addedAt) }) : relativeTime(member.addedAt)}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-secondary md:table-cell">
                {member.lastLoginAt ? relativeTime(member.lastLoginAt) : common('never')}
              </TableCell>
              <TableCell>
                {member.userId !== meId && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={t('actions', { name: member.name })}
                      className="flex size-9 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
                    >
                      <MoreHorizontal className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => onEdit(member)}>
                        <Pencil className="size-4" />
                        {t('changeRole')}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        destructive
                        disabled={Boolean(removeProblem)}
                        title={removeProblem ? errors(removeProblem) : undefined}
                        onSelect={() => onRemove(member)}
                      >
                        <UserMinus className="size-4" />
                        {t('remove')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function AddDialog({
  roles,
  onClose,
  onAdd,
}: {
  roles: PlatformRole[];
  onClose: () => void;
  onAdd: (input: { identifier: string; roleId: string }) => Promise<TeamMember>;
}) {
  const t = useTranslations('team.addDialog');
  const common = useTranslations('common');
  const errorText = useErrorText();
  const [identifier, setIdentifier] = useState('');
  const [roleId, setRoleId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!normalizeIdentifier(identifier)) return setError(errorText('invalidIdentifier'));
    if (!roleId) return setError(errorText('roleRequired'));
    setBusy(true);
    try {
      const member = await onAdd({ identifier, roleId });
      toast.success(t('added', { name: member.name, role: member.role.name }));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()} title={t('title')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('hint')}</p>
        <Field htmlFor="team-identifier" label={t('identifier')} hint={t('identifierHint')}>
          <Input id="team-identifier" autoFocus autoComplete="off" value={identifier} onChange={(event) => setIdentifier(event.target.value)} />
        </Field>
        <Field htmlFor="team-role" label={t('role')}>
          <Select id="team-role" value={roleId} onChange={(event) => setRoleId(event.target.value)}>
            <option value="" disabled>
              {t('chooseRole')}
            </option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </Select>
        </Field>
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RoleDialog({
  member,
  roles,
  onClose,
  onSave,
}: {
  member: TeamMember;
  roles: PlatformRole[];
  onClose: () => void;
  onSave: (roleId: string) => Promise<TeamMember>;
}) {
  const t = useTranslations('team.roleDialog');
  const common = useTranslations('common');
  const errorText = useErrorText();
  const [roleId, setRoleId] = useState(member.role.id);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (roleId === member.role.id) return onClose();
    setBusy(true);
    try {
      const saved = await onSave(roleId);
      toast.success(t('saved', { name: saved.name, role: saved.role.name }));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()} title={t('title', { name: member.name })} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{t('title', { name: member.name })}</legend>
          {roles.map((role) => (
            <label key={role.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-divider p-3 has-[:checked]:border-ink">
              <input type="radio" name="role" className="mt-1 accent-ink" checked={roleId === role.id} onChange={() => setRoleId(role.id)} />
              <span className="flex flex-col">
                <span className="font-semibold">{role.name}</span>
                <span className="text-[13px] text-secondary">{role.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-[13px] text-secondary">{t('hint')}</p>
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Read-only matrix: which platform permission each role has (§5). */
function RolesMatrix({ roles }: { roles: PlatformRole[] }) {
  const t = useTranslations('team');
  const permissions = useTranslations('team.permissions');
  const groups = [...new Set(PLATFORM_PERMISSIONS.map((permission) => permission.split('.')[1]!))];
  type LabelKey = Parameters<typeof permissions>[0];

  return (
    <section aria-label={t('rolesTitle')}>
      <Card className="mb-3">
        <CardHeader title={t('rolesTitle')} description={t('rolesHint')} />
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {roles.map((role) => (
            <li key={role.id} className="rounded-xl border border-divider p-3">
              <span className="block font-semibold">{role.name}</span>
              <span className="block text-[13px] text-secondary">{role.description}</span>
              <span className="mt-1 block text-[13px] font-semibold text-ink-soft">{t('members', { count: role.memberCount })}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell className="min-w-56">{t('permission')}</TableHeaderCell>
            {roles.map((role) => (
              <TableHeaderCell key={role.id} className="text-center">
                {role.name}
              </TableHeaderCell>
            ))}
          </tr>
        </TableHead>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group}>
              <tr className="bg-background">
                <th scope="colgroup" colSpan={roles.length + 1} className="px-4 py-2 text-left text-xs font-bold tracking-wide text-secondary uppercase">
                  {permissions(`groups.${group}` as LabelKey)}
                </th>
              </tr>
              {PLATFORM_PERMISSIONS.filter((permission) => permission.split('.')[1] === group).map((permission) => (
                <TableRow key={permission}>
                  <TableCell>{permissions(`labels.${permission}` as LabelKey)}</TableCell>
                  {roles.map((role) => (
                    <TableCell key={role.id} className="text-center">
                      {role.permissions.includes(permission) ? (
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

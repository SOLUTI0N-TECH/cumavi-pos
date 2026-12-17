'use client';

import {
  Avatar,
  Button,
  Card,
  CardHeader,
  cn,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  StatusPill,
  Switch,
} from '@cumavi-pos/ui';
import { Ban, Copy, KeyRound, MoreHorizontal, Pencil, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { useRoles } from '@/panel/features/roles/presentation/use-roles';
import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { branchesProblem, isManageable, type Member, newMemberProblem } from '../domain/member';
import { useMembers, useTeamMutations } from './use-team';

/** A temporary password to show once: after adding someone or resetting theirs. */
interface Handover {
  name: string;
  email: string | null;
  password: string | null;
}

/** Configuración → Equipo (N8): members, their role and branches. */
export function TeamView() {
  const t = useTranslations('panel.team');
  const { can } = useActiveBusiness();
  const members = useMembers();
  const [adding, setAdding] = useState(false);
  const [handover, setHandover] = useState<Handover | null>(null);

  return (
    <RequirePermission anyOf={['member.view']}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[15px] text-secondary">{t('description')}</p>
        {can('member.invite') && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <UserPlus className="size-4" />
            {t('add')}
          </Button>
        )}
      </div>
      {members.isPending ? (
        <PageSkeleton blocks={2} />
      ) : members.isError ? (
        <LoadError error={members.error} onRetry={() => members.refetch()} />
      ) : (
        <MembersCard members={members.data} onHandover={setHandover} />
      )}
      {adding && members.data && (
        <AddMemberDialog members={members.data} onClose={() => setAdding(false)} onAdded={setHandover} />
      )}
      {handover && <PasswordDialog {...handover} onClose={() => setHandover(null)} />}
    </RequirePermission>
  );
}

/** "Sopocachi, Miraflores" or "Todas las sucursales". */
function useAccessText() {
  const t = useTranslations('panel.team');
  const branches = useBranches();
  return (access: { allBranches: boolean; branchIds: string[] }) =>
    access.allBranches
      ? t('allBranches')
      : access.branchIds.map((id) => branches.data?.find((branch) => branch.id === id)?.name ?? id).join(', ');
}

type MemberAction = 'suspend' | 'reactivate' | 'remove' | 'resetPassword';

function MembersCard({ members, onHandover }: { members: Member[]; onHandover: (handover: Handover) => void }) {
  const t = useTranslations('panel.team');
  const { membership } = useActiveBusiness();
  const accessText = useAccessText();
  const [editing, setEditing] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<{ member: Member; action: MemberAction } | null>(null);

  return (
    <Card>
      <CardHeader title={t('membersTitle', { count: members.length })} />
      {members.length === 0 ? (
        <EmptyState dashed icon={<Users className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {members.map((member) => (
            <li key={member.id} className={cn('flex items-center gap-3 py-3', member.status === 'suspended' && 'opacity-70')}>
              <Avatar name={member.name} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold">{member.name}</span>
                  {member.isOwner && <StatusPill tone="info">{t('owner')}</StatusPill>}
                  {member.id === membership.id && <StatusPill tone="neutral">{t('you')}</StatusPill>}
                  {member.status === 'suspended' && <StatusPill tone="error">{t('suspended')}</StatusPill>}
                </span>
                <span className="truncate text-[13px] text-secondary">
                  {[member.role.name, accessText(member), member.email].filter(Boolean).join(' · ')}
                </span>
              </span>
              {isManageable(member, membership.id) && (
                <MemberActions
                  member={member}
                  onEdit={() => setEditing(member)}
                  onConfirm={(action) => setConfirm({ member, action })}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-secondary">{t('ownerNote')}</p>
      {editing && <AccessDialog member={editing} onClose={() => setEditing(null)} />}
      {confirm && <MemberConfirm {...confirm} onClose={() => setConfirm(null)} onHandover={onHandover} />}
    </Card>
  );
}

function MemberActions({
  member,
  onEdit,
  onConfirm,
}: {
  member: Member;
  onEdit: () => void;
  onConfirm: (action: MemberAction) => void;
}) {
  const t = useTranslations('panel.team');
  const { can } = useActiveBusiness();
  if (!can('member.update') && !can('member.remove')) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('actions', { name: member.name })}
        className="flex size-9 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
      >
        <MoreHorizontal className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {can('member.update') && (
          <>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil className="size-4" />
              {t('editAccess')}
            </DropdownMenuItem>
            {member.status === 'active' ? (
              <DropdownMenuItem onSelect={() => onConfirm('suspend')}>
                <Ban className="size-4" />
                {t('suspend')}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => onConfirm('reactivate')}>
                <UserCheck className="size-4" />
                {t('reactivate')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => onConfirm('resetPassword')}>
              <KeyRound className="size-4" />
              {t('resetPassword')}
            </DropdownMenuItem>
          </>
        )}
        {can('member.remove') && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => onConfirm('remove')}>
              <Trash2 className="size-4" />
              {t('remove')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MemberConfirm({
  member,
  action,
  onClose,
  onHandover,
}: {
  member: Member;
  action: MemberAction;
  onClose: () => void;
  onHandover: (handover: Handover) => void;
}) {
  const t = useTranslations('panel.team');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { update, remove, resetPassword } = useTeamMutations();
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(`confirm.${action}.title`, { name: member.name })}
      message={t(`confirm.${action}.message`)}
      confirmLabel={t(`confirm.${action}.button`)}
      cancelLabel={common('cancel')}
      closeLabel={common('close')}
      tone={action === 'reactivate' ? 'primary' : 'danger'}
      errorText={errorText}
      onConfirm={async () => {
        if (action === 'resetPassword') {
          const password = await resetPassword.mutateAsync(member.id);
          onHandover({ name: member.name, email: member.email, password });
          return;
        }
        if (action === 'remove') await remove.mutateAsync(member.id);
        else await update.mutateAsync({ id: member.id, patch: { status: action === 'suspend' ? 'suspended' : 'active' } });
        toast.success(t(`confirm.${action}.done`, { name: member.name }));
      }}
    />
  );
}

/** Role and branches (USR-R4: every branch, or at least one). */
function AccessFields({
  roleId,
  allBranches,
  branchIds,
  onChange,
  error,
}: {
  roleId: string;
  allBranches: boolean;
  branchIds: string[];
  onChange: (changes: Partial<{ roleId: string; allBranches: boolean; branchIds: string[] }>) => void;
  error?: string;
}) {
  const t = useTranslations('panel.team.form');
  const validationText = useValidationText();
  const roles = useRoles();
  const branches = useBranches();
  const active = (branches.data ?? []).filter((branch) => branch.isActive);

  return (
    <>
      <SelectField id="member-role" label={t('role')} value={roleId} onChange={(event) => onChange({ roleId: event.target.value })}>
        <option value="" disabled>
          {t('chooseRole')}
        </option>
        {roles.data?.map((role) => (
          <option key={role.id} value={role.id}>
            {role.name}
          </option>
        ))}
      </SelectField>
      {roleId && roles.data && (
        <p className="-mt-2 text-[13px] text-secondary">{roles.data.find((role) => role.id === roleId)?.description}</p>
      )}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold">{t('branches')}</legend>
        <Switch checked={allBranches} onCheckedChange={(checked) => onChange({ allBranches: checked })} label={t('allBranches')} description={t('allBranchesHint')} />
        {!allBranches && (
          <div className="flex flex-col gap-2 rounded-xl border border-divider p-3">
            {active.map((branch) => (
              <label key={branch.id} className="flex items-center gap-3 text-[15px]">
                <input
                  type="checkbox"
                  className="size-4 accent-ink"
                  checked={branchIds.includes(branch.id)}
                  onChange={(event) =>
                    onChange({
                      branchIds: event.target.checked ? [...branchIds, branch.id] : branchIds.filter((id) => id !== branch.id),
                    })
                  }
                />
                {branch.name}
                <span className="text-[13px] text-secondary">{branch.code}</span>
              </label>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {validationText(error)}
          </p>
        )}
      </fieldset>
    </>
  );
}

function AddMemberDialog({
  members,
  onClose,
  onAdded,
}: {
  members: Member[];
  onClose: () => void;
  onAdded: (handover: Handover) => void;
}) {
  const t = useTranslations('panel.team.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { add } = useTeamMutations();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [access, setAccess] = useState({ roleId: '', allBranches: false, branchIds: [] as string[] });
  const [submitted, setSubmitted] = useState(false);
  const input = { name, email, ...access };
  const problem = newMemberProblem(input, members);
  const shown = submitted ? problem : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (problem) return;
    try {
      const { member, temporaryPassword } = await add.mutateAsync(input);
      toast.success(t('added', { name: member.name }));
      onClose();
      onAdded({ name: member.name, email: member.email, password: temporaryPassword });
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !add.isPending && onClose()} title={t('addTitle')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('addHint')}</p>
        <TextField
          id="member-name"
          label={t('name')}
          autoFocus
          autoComplete="off"
          value={name}
          error={shown === 'nameRequired' ? shown : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          id="member-email"
          label={t('email')}
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          error={shown === 'invalidEmail' || shown === 'alreadyMember' ? shown : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />
        <AccessFields
          {...access}
          error={shown === 'roleRequired' || shown === 'branchesRequired' ? shown : undefined}
          onChange={(changes) => setAccess((current) => ({ ...current, ...changes }))}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={add.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={add.isPending}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** The temporary password, shown once, to share with the person. */
function PasswordDialog({ name, email, password, onClose }: Handover & { onClose: () => void }) {
  const t = useTranslations('panel.team.password');
  const common = useTranslations('panel.common');

  async function copy() {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={t('title', { name })} closeLabel={common('close')}>
      <div className="flex flex-col gap-4">
        {password ? (
          <>
            <p className="text-[15px] text-secondary">{t('hint', { name, email: email ?? '' })}</p>
            <div className="flex items-center gap-2 rounded-xl border border-divider bg-surface-muted p-3">
              <code className="flex-1 font-mono text-lg font-semibold tracking-wide">{password}</code>
              <Button size="sm" variant="secondary" onClick={copy}>
                <Copy className="size-4" />
                {t('copy')}
              </Button>
            </div>
            <p className="text-[13px] text-secondary">{t('once')}</p>
          </>
        ) : (
          <p className="text-[15px] text-secondary">{t('existing', { name })}</p>
        )}
        <div className="flex justify-end">
          <Button onClick={onClose}>{t('done')}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function AccessDialog({ member, onClose }: { member: Member; onClose: () => void }) {
  const t = useTranslations('panel.team.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { update } = useTeamMutations();
  const [access, setAccess] = useState({ roleId: member.role.id, allBranches: member.allBranches, branchIds: member.branchIds });
  const problem = branchesProblem(access);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (problem) return;
    try {
      await update.mutateAsync({ id: member.id, patch: access });
      toast.success(t('saved', { name: member.name }));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !update.isPending && onClose()}
      title={t('editTitle', { name: member.name })}
      closeLabel={common('close')}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <AccessFields {...access} error={problem ?? undefined} onChange={(changes) => setAccess((current) => ({ ...current, ...changes }))} />
        <p className="text-[13px] text-secondary">{t('appliesNow')}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={update.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={update.isPending} disabled={Boolean(problem)}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

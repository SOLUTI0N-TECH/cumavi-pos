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
import { Ban, MessageCircle, MoreHorizontal, Pencil, RotateCcw, Trash2, UserCheck, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

import { formatPhone, normalizePhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { useRoles } from '@/panel/features/roles/presentation/use-roles';
import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import {
  branchesProblem,
  daysLeft,
  INVITATION_DAYS,
  type Invitation,
  invitationProblem,
  isExpired,
  isManageable,
  type Member,
} from '../domain/member';
import { useInvitations, useMembers, useTeamMutations } from './use-team';

/** Configuración → Equipo (N8): members, their role and branches, and invitations. */
export function TeamView() {
  const t = useTranslations('panel.team');
  const { can } = useActiveBusiness();
  const members = useMembers();
  const invitations = useInvitations(can('member.view'));
  const [inviting, setInviting] = useState(false);

  return (
    <RequirePermission anyOf={['member.view']}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[15px] text-secondary">{t('description')}</p>
        {can('member.invite') && (
          <Button size="sm" onClick={() => setInviting(true)}>
            <UserPlus className="size-4" />
            {t('invite')}
          </Button>
        )}
      </div>
      {members.isPending ? (
        <PageSkeleton blocks={2} />
      ) : members.isError ? (
        <LoadError error={members.error} onRetry={() => members.refetch()} />
      ) : (
        <div className="flex flex-col gap-5">
          <MembersCard members={members.data} />
          <InvitationsCard invitations={invitations.data ?? []} loading={invitations.isPending} />
        </div>
      )}
      {inviting && members.data && <InviteDialog members={members.data} onClose={() => setInviting(false)} />}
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

function MembersCard({ members }: { members: Member[] }) {
  const t = useTranslations('panel.team');
  const { membership } = useActiveBusiness();
  const accessText = useAccessText();
  const [editing, setEditing] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<{ member: Member; action: 'suspend' | 'reactivate' | 'remove' } | null>(null);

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
                  {[member.role.name, accessText(member), formatPhone(member.phone)].join(' · ')}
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
      {confirm && <MemberConfirm {...confirm} onClose={() => setConfirm(null)} />}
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
  onConfirm: (action: 'suspend' | 'reactivate' | 'remove') => void;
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
}: {
  member: Member;
  action: 'suspend' | 'reactivate' | 'remove';
  onClose: () => void;
}) {
  const t = useTranslations('panel.team');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { update, remove } = useTeamMutations();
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

function InviteDialog({ members, onClose }: { members: Member[]; onClose: () => void }) {
  const t = useTranslations('panel.team.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { invite } = useTeamMutations();
  const [phone, setPhone] = useState('');
  const [access, setAccess] = useState({ roleId: '', allBranches: false, branchIds: [] as string[] });
  const [submitted, setSubmitted] = useState(false);
  const input = { phone, ...access };
  const problem = invitationProblem(input, members);
  const shown = submitted ? problem : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (problem) return;
    try {
      await invite.mutateAsync({ ...input, phone: normalizePhone(phone) });
      toast.success(t('invited', { phone: formatPhone(phone) }));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !invite.isPending && onClose()} title={t('inviteTitle')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('inviteHint', { days: INVITATION_DAYS })}</p>
        <TextField
          id="invite-phone"
          label={t('phone')}
          inputMode="tel"
          autoFocus
          autoComplete="off"
          value={phone}
          error={shown === 'invalidMobileNumber' || shown === 'alreadyMember' ? shown : undefined}
          onChange={(event) => setPhone(event.target.value)}
        />
        <AccessFields
          {...access}
          error={shown === 'roleRequired' || shown === 'branchesRequired' ? shown : undefined}
          onChange={(changes) => setAccess((current) => ({ ...current, ...changes }))}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={invite.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={invite.isPending}>
            {t('send')}
          </Button>
        </div>
      </form>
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

const noSubscription = () => () => {};

function InvitationsCard({ invitations, loading }: { invitations: Invitation[]; loading: boolean }) {
  const t = useTranslations('panel.team');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const accessText = useAccessText();
  const { business, can } = useActiveBusiness();
  const { invite, revoke } = useTeamMutations();
  const [revoking, setRevoking] = useState<Invitation | null>(null);
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => '');

  async function resend(invitation: Invitation) {
    try {
      await invite.mutateAsync({
        phone: invitation.phone,
        roleId: invitation.role.id,
        allBranches: invitation.allBranches,
        branchIds: invitation.branchIds,
      });
      toast.success(t('invitations.resent', { phone: formatPhone(invitation.phone) }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('invitations.title')} description={t('invitations.hint')} />
      {loading ? (
        <PageSkeleton blocks={1} />
      ) : invitations.length === 0 ? (
        <p className="text-sm text-secondary">{t('invitations.none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {invitations.map((invitation) => {
            const expired = isExpired(invitation);
            const message = t('invitations.message', {
              business: business.name,
              role: invitation.role.name,
              url: `${origin}/panel/ingresar/`,
              phone: formatPhone(invitation.phone),
            });
            return (
              <li key={invitation.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{formatPhone(invitation.phone)}</span>
                    {expired ? (
                      <StatusPill tone="error">{t('invitations.expired')}</StatusPill>
                    ) : (
                      <StatusPill tone="warning">{t('invitations.daysLeft', { count: daysLeft(invitation) })}</StatusPill>
                    )}
                  </span>
                  <span className="text-[13px] text-secondary">
                    {[invitation.role.name, accessText(invitation), t('invitations.by', { name: invitation.invitedBy, date: dateTime(invitation.createdAt, { withTime: false }) })].join(' · ')}
                  </span>
                </span>
                {can('member.invite') && (
                  <span className="flex flex-wrap gap-2">
                    {expired ? (
                      <Button size="sm" variant="secondary" loading={invite.isPending} onClick={() => resend(invitation)}>
                        <RotateCcw className="size-4" />
                        {t('invitations.resend')}
                      </Button>
                    ) : (
                      <a
                        href={whatsappLink(invitation.phone, message)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-2 rounded-full border border-border-soft px-4 text-sm font-semibold transition-colors hover:border-ink"
                      >
                        <MessageCircle className="size-4" />
                        {t('invitations.share')}
                      </a>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => setRevoking(invitation)}>
                      {t('invitations.revoke')}
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {revoking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRevoking(null)}
          title={t('invitations.revokeTitle', { phone: formatPhone(revoking.phone) })}
          message={t('invitations.revokeMessage')}
          confirmLabel={t('invitations.revoke')}
          cancelLabel={common('cancel')}
          closeLabel={common('close')}
          tone="danger"
          errorText={errorText}
          onConfirm={async () => {
            await revoke.mutateAsync(revoking.id);
            toast.success(t('invitations.revoked'));
          }}
        />
      )}
    </Card>
  );
}

'use client';

import { Button, buttonClasses, Card, CardHeader, Dialog, StatusPill } from '@cumavi-pos/ui';
import { Copy, KeyRound, MessageCircle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { ActionDialog } from '@/shared/action-dialog';
import { adminConfig, awaitsBackend } from '@/shared/config';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone, whatsappUrl } from '@/shared/search';
import { useErrorText } from '@/shared/use-error-text';
import type { AdminBusinessDetail } from '../domain/admin-business';
import { isExpired } from '../domain/registration';
import { useRenewOwnerInvitation, useResetOwnerPassword } from './use-businesses';

/** Text of the owner invitation for WhatsApp: who invited, where to enter and until when. */
export function useInvitationMessage(): (business: Pick<AdminBusinessDetail, 'name' | 'ownerInvitation'>) => string {
  const t = useTranslations('ownerInvitation');
  const format = useFormatter();
  return (business) =>
    business.ownerInvitation
      ? t('message', {
          name: business.ownerInvitation.name.split(' ')[0] ?? business.ownerInvitation.name,
          business: business.name,
          phone: formatPhone(business.ownerInvitation.phone),
          url: `${adminConfig.webUrl}/panel/ingresar`,
          date: format.dateTime(new Date(business.ownerInvitation.expiresAt), { day: 'numeric', month: 'long' }),
        })
      : '';
}

/** Owner of the business, or the pending invitation of an assisted registration (ADM-R5). */
export function OwnerCard({ business }: { business: AdminBusinessDetail }) {
  const t = useTranslations('businessDetail');
  const invitationTexts = useTranslations('ownerInvitation');
  const common = useTranslations('common');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const can = useCanAdmin();
  const errorText = useErrorText();
  const renew = useRenewOwnerInvitation();
  const message = useInvitationMessage();
  const invitation = business.ownerInvitation;
  const whatsapp = whatsappUrl(business.owner.phone);

  if (invitation) {
    const expired = isExpired(invitation, now.getTime());
    return (
      <Card>
        <CardHeader title={t('owner')} />
        <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
          {invitation.name}
          <StatusPill tone={expired ? 'error' : 'warning'}>{invitationTexts(expired ? 'expired' : 'pending')}</StatusPill>
        </p>
        <p className="text-[15px] text-secondary">{formatPhone(invitation.phone)}</p>
        <p className="mt-2 text-[13px] text-secondary">
          {invitationTexts(expired ? 'expiredOn' : 'expiresOn', {
            date: format.dateTime(new Date(invitation.expiresAt), { dateStyle: 'medium' }),
            name: invitation.invitedBy,
          })}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {!expired && whatsapp && (
            <a
              href={`${whatsapp}?text=${encodeURIComponent(message(business))}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary', 'sm')}
            >
              <MessageCircle className="size-4" />
              {invitationTexts('share')}
            </a>
          )}
          {can('platform.businesses.create') && (
            <Button
              size="sm"
              variant={expired ? 'primary' : 'ghost'}
              loading={renew.isPending}
              onClick={async () => {
                try {
                  await renew.mutateAsync(business.id);
                  toast.success(invitationTexts('renewed'));
                } catch (error) {
                  toast.error(errorText(error));
                }
              }}
            >
              <RotateCcw className="size-4" />
              {invitationTexts('renew')}
            </Button>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title={t('owner')} />
      {can('platform.users.view') && business.owner.id && !awaitsBackend('users') ? (
        <Link href={`/usuarios/${business.owner.id}`} className="text-lg font-bold hover:underline">
          {business.owner.displayName}
        </Link>
      ) : (
        <p className="text-lg font-bold">{business.owner.displayName}</p>
      )}
      <p className="text-[15px] text-secondary">
        {[formatPhone(business.owner.phone), business.owner.email].filter(Boolean).join(' · ') || common('empty')}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
            <MessageCircle className="size-4" />
            {t('whatsapp')}
          </a>
        )}
        {can('platform.users.manage') && business.owner.id && (
          <ResetOwnerPassword userId={business.owner.id} name={business.owner.displayName} />
        )}
      </div>
    </Card>
  );
}

/** A temporary password for an owner who forgot theirs: shown once, changed on sign-in. */
function ResetOwnerPassword({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations('businessDetail.resetPassword');
  const common = useTranslations('common');
  const reset = useResetOwnerPassword();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState<string | null>(null);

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
    <>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>
        <KeyRound className="size-4" />
        {t('action')}
      </Button>
      <ActionDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('confirmTitle', { name })}
        message={t('confirmMessage', { name })}
        confirmLabel={t('confirm')}
        tone="primary"
        onConfirm={async () => {
          setPassword(await reset.mutateAsync(userId));
        }}
      />
      {password && (
        <Dialog open onOpenChange={(open) => !open && setPassword(null)} title={t('title', { name })} closeLabel={common('close')}>
          <div className="flex flex-col gap-4">
            <p className="text-[15px] text-secondary">{t('hint', { name })}</p>
            <div className="flex items-center gap-2 rounded-xl border border-divider bg-surface-muted p-3">
              <code className="flex-1 font-mono text-lg font-semibold tracking-wide">{password}</code>
              <Button size="sm" variant="secondary" onClick={copy}>
                <Copy className="size-4" />
                {t('copy')}
              </Button>
            </div>
            <p className="text-[13px] text-secondary">{t('once')}</p>
            <div className="flex justify-end">
              <Button onClick={() => setPassword(null)}>{t('done')}</Button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

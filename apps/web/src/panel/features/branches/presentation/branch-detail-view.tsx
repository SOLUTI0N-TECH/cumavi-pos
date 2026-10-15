'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, Card, CardHeader, ConfirmDialog, EmptyState, StatusPill, Switch } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Power, SearchX, Star } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import {
  type BranchDetail,
  type BranchForm,
  type BranchPatch,
  branchSchema,
  branchToForm,
  formToBranchInput,
} from '../domain/branch';
import { BranchFields } from './branch-fields';
import { CashRegistersCard } from './cash-registers-card';
import { OpeningHoursCard } from './opening-hours-card';
import { useBranch, useBranchMutations } from './use-branches';

/** Configuración → Sucursales → one branch: data, online options, schedule, cash registers. */
export function BranchDetailView({ branchId }: { branchId: string }) {
  const t = useTranslations('panel.branches');
  const { business } = useActiveBusiness();
  const branch = useBranch(branchId);

  return (
    <RequirePermission anyOf={['branch.manage', 'cash_register.manage']}>
      <Link
        href={`/panel/${business.slug}/configuracion/sucursales/`}
        className="mb-4 inline-flex items-center gap-2 text-[15px] font-semibold text-secondary hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {t('back')}
      </Link>
      {branch.isPending ? (
        <PageSkeleton />
      ) : branch.isError ? (
        isApiError(branch.error) && (branch.error.status === 404 || branch.error.status === 403) ? (
          <EmptyState icon={<SearchX className="size-7" />} title={t('notFoundTitle')} message={t('notFoundMessage')} />
        ) : (
          <LoadError error={branch.error} onRetry={() => branch.refetch()} />
        )
      ) : (
        <BranchDetail branch={branch.data} />
      )}
    </RequirePermission>
  );
}

function BranchDetail({ branch }: { branch: BranchDetail }) {
  const t = useTranslations('panel.branches');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { can, canIn } = useActiveBusiness();
  const { update } = useBranchMutations();
  const [confirming, setConfirming] = useState(false);
  const manage = can('branch.manage');

  async function patch(changes: BranchPatch, success: string) {
    try {
      await update.mutateAsync({ id: branch.id, patch: changes });
      toast.success(success);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-surface text-base font-bold">
            {branch.code}
          </span>
          <h2 className="text-2xl font-bold tracking-tight">{branch.name}</h2>
          {branch.isDefault && <StatusPill tone="info">{t('default')}</StatusPill>}
          {!branch.isActive && <StatusPill tone="neutral">{t('inactive')}</StatusPill>}
        </div>
        {manage && (
          <div className="flex flex-wrap gap-2">
            {!branch.isDefault && branch.isActive && (
              <Button
                size="sm"
                variant="secondary"
                loading={update.isPending && update.variables?.patch.isDefault === true}
                onClick={() => patch({ isDefault: true }, t('madeDefault'))}
              >
                <Star className="size-4" />
                {t('makeDefault')}
              </Button>
            )}
            <Button
              size="sm"
              variant={branch.isActive ? 'danger' : 'primary'}
              onClick={() => setConfirming(true)}
            >
              <Power className="size-4" />
              {branch.isActive ? t('deactivate') : t('activate')}
            </Button>
          </div>
        )}
      </header>

      <div className="grid gap-4 xl:grid-cols-2">
        <BranchDataCard branch={branch} editable={manage} />
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title={t('onlineTitle')} description={t('onlineDescription')} />
            <div className="flex flex-col gap-5">
              <Switch
                checked={branch.sellsOnline}
                disabled={!manage || update.isPending}
                onCheckedChange={(value) => patch({ sellsOnline: value }, t('onlineUpdated'))}
                label={t('sellsOnline')}
                description={t('sellsOnlineHint')}
              />
              <Switch
                checked={branch.pickupEnabled}
                disabled={!manage || update.isPending || !branch.sellsOnline}
                onCheckedChange={(value) => patch({ pickupEnabled: value }, t('onlineUpdated'))}
                label={t('pickupEnabled')}
              />
              <Switch
                checked={branch.deliveryEnabled}
                disabled={!manage || update.isPending || !branch.sellsOnline}
                onCheckedChange={(value) => patch({ deliveryEnabled: value }, t('onlineUpdated'))}
                label={t('deliveryEnabled')}
              />
            </div>
          </Card>
          <CashRegistersCard
            branchId={branch.id}
            registers={branch.cashRegisters}
            editable={canIn('cash_register.manage', branch.id)}
          />
        </div>
        <div className="xl:col-span-2">
          <OpeningHoursCard key={branch.id} branchId={branch.id} hours={branch.openingHours} editable={manage} />
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={
          branch.isActive ? t('deactivateTitle', { name: branch.name }) : t('activateTitle', { name: branch.name })
        }
        message={branch.isActive ? t('deactivateMessage') : t('activateMessage')}
        confirmLabel={branch.isActive ? t('deactivate') : t('activate')}
        cancelLabel={common('cancel')}
        closeLabel={common('close')}
        tone={branch.isActive ? 'danger' : 'primary'}
        errorText={errorText}
        onConfirm={async () => {
          await update.mutateAsync({ id: branch.id, patch: { isActive: !branch.isActive } });
          toast.success(branch.isActive ? t('deactivated') : t('activated'));
        }}
      />
    </>
  );
}

function BranchDataCard({ branch, editable }: { branch: BranchDetail; editable: boolean }) {
  const t = useTranslations('panel.branches');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { update } = useBranchMutations();
  const form = useForm<BranchForm, unknown, z.output<typeof branchSchema>>({
    resolver: zodResolver(branchSchema),
    defaultValues: branchToForm(branch),
  });
  const { isDirty, isSubmitting } = form.formState;

  async function submit(values: z.output<typeof branchSchema>) {
    try {
      const saved = await update.mutateAsync({ id: branch.id, patch: formToBranchInput(values) });
      form.reset(branchToForm(saved));
      toast.success(common('saved'));
    } catch (error) {
      if (isApiError(error) && error.code === 'branchNameTaken') form.setError('name', { message: errorText(error) });
      else if (isApiError(error) && error.code === 'branchCodeTaken') form.setError('code', { message: errorText(error) });
      else toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('dataTitle')} />
      {!editable && <p className="mb-4 text-[13px] text-secondary">{common('readOnly')}</p>}
      <form className="flex flex-col gap-5" onSubmit={form.handleSubmit(submit)} noValidate>
        <BranchFields form={form} suggestedCode={branch.code} disabled={!editable} />
        {editable && (
          <div className="flex justify-end gap-2">
            {isDirty && (
              <Button variant="ghost" onClick={() => form.reset(branchToForm(branch))} disabled={isSubmitting}>
                {common('discard')}
              </Button>
            )}
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              {common('save')}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}

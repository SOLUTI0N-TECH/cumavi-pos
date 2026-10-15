'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, Dialog, EmptyState, StatusPill } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronRight, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { canUseBranch } from '@/panel/features/session/domain/permissions';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { type Branch, type BranchForm, branchSchema, formToBranchInput, nextBranchCode } from '../domain/branch';
import { BranchFields } from './branch-fields';
import { useBranches, useBranchMutations } from './use-branches';

/** Configuración → Sucursales y cajas: list and "Nueva sucursal". */
export function BranchesView() {
  const t = useTranslations('panel.branches');
  const { can, membership } = useActiveBusiness();
  const branches = useBranches();
  const [creating, setCreating] = useState(false);
  // Without branch.manage the API lists only the member's branches; demo data mirrors that.
  const visible = branches.data?.filter(
    (branch) => can('branch.manage') || canUseBranch(membership, branch.id),
  );

  return (
    <RequirePermission anyOf={['branch.manage', 'cash_register.manage']}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-secondary">
          {visible ? t('count', { count: visible.length }) : null}
        </p>
        {can('branch.manage') && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            {t('new')}
          </Button>
        )}
      </div>
      {branches.isPending ? (
        <PageSkeleton blocks={2} />
      ) : branches.isError ? (
        <LoadError error={branches.error} onRetry={() => branches.refetch()} />
      ) : !visible || visible.length === 0 ? (
        <EmptyState icon={<MapPin className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((branch) => (
            <li key={branch.id}>
              <BranchCard branch={branch} />
            </li>
          ))}
        </ul>
      )}
      {creating && branches.data && (
        <NewBranchDialog existing={branches.data} onClose={() => setCreating(false)} />
      )}
    </RequirePermission>
  );
}

function BranchCard({ branch }: { branch: Branch }) {
  const t = useTranslations('panel.branches');
  const { business } = useActiveBusiness();
  return (
    <Link
      href={`/panel/${business.slug}/configuracion/sucursales/${branch.id}/`}
      className="flex items-center gap-4 rounded-2xl border border-divider bg-surface p-4 transition hover:border-ink"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background text-sm font-bold">
        {branch.code}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold">{branch.name}</span>
        <span className="truncate text-[13px] text-secondary">
          {[branch.address, branch.zone, branch.city].filter(Boolean).join(', ')}
        </span>
        <span className="flex flex-wrap gap-1.5">
          {branch.isDefault && <StatusPill tone="info">{t('default')}</StatusPill>}
          {!branch.isActive && <StatusPill tone="neutral">{t('inactive')}</StatusPill>}
          {branch.isActive && branch.sellsOnline && <StatusPill tone="success">{t('online')}</StatusPill>}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-secondary" />
    </Link>
  );
}

function NewBranchDialog({ existing, onClose }: { existing: Branch[]; onClose: () => void }) {
  const t = useTranslations('panel.branches');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business } = useActiveBusiness();
  const { create } = useBranchMutations();
  const suggestedCode = nextBranchCode(existing.map((branch) => branch.code));
  const defaults = existing.find((branch) => branch.isDefault) ?? existing[0];
  const form = useForm<BranchForm, unknown, z.output<typeof branchSchema>>({
    resolver: zodResolver(branchSchema),
    defaultValues: {
      name: '',
      code: '',
      department: defaults?.department ?? 'la_paz',
      city: defaults?.city ?? '',
      zone: '',
      address: '',
      phone: '',
      whatsapp: '',
    },
  });

  async function submit(values: z.output<typeof branchSchema>) {
    try {
      const branch = await create.mutateAsync(formToBranchInput(values));
      toast.success(t('created'));
      onClose();
      router.push(`/panel/${business.slug}/configuracion/sucursales/${branch.id}/`);
    } catch (error) {
      if (isApiError(error) && error.code === 'branchNameTaken') form.setError('name', { message: errorText(error) });
      else if (isApiError(error) && error.code === 'branchCodeTaken') form.setError('code', { message: errorText(error) });
      else toast.error(errorText(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !form.formState.isSubmitting && onClose()}
      title={t('newTitle')}
      closeLabel={common('close')}
      className="sm:w-[min(640px,calc(100vw-2rem))]"
    >
      <form className="flex flex-col gap-5" onSubmit={form.handleSubmit(submit)} noValidate>
        <BranchFields form={form} suggestedCode={suggestedCode} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={form.formState.isSubmitting}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={form.formState.isSubmitting}>
            {common('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

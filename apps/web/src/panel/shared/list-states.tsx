'use client';

import { Button, EmptyState, Skeleton } from '@cumavi-pos/ui';
import { CloudOff, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import { useErrorText } from './use-error-text';

/** Placeholder blocks while a page loads. */
export function PageSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      {Array.from({ length: blocks }, (_, index) => (
        <Skeleton key={index} className="h-40 w-full rounded-2xl" />
      ))}
    </div>
  );
}

/** Failed load with the backend's reason and a retry button. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations('panel.common');
  const errorText = useErrorText();
  return (
    <EmptyState
      icon={<CloudOff className="size-7" />}
      title={t('loadError')}
      message={errorText(error)}
      action={<Button onClick={onRetry}>{t('retry')}</Button>}
    />
  );
}

/** Renders the page only with one of the permissions (in the active branch). */
export function RequirePermission({ anyOf, children }: { anyOf: readonly Permission[]; children: ReactNode }) {
  const t = useTranslations('panel.common');
  const { can } = useActiveBusiness();
  if (anyOf.some((permission) => can(permission))) return children;
  return (
    <EmptyState icon={<Lock className="size-7" />} title={t('noPermissionTitle')} message={t('noPermissionMessage')} />
  );
}

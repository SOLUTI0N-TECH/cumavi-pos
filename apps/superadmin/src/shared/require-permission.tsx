'use client';

import { EmptyState } from '@cumavi-pos/ui';
import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { canAnyAdmin, type PlatformPermission } from '@/features/session/domain/admin-session';
import { useSignedInSession } from '@/features/session/presentation/session-provider';

/** Renders the page only with one of the platform permissions (ADM-R4). */
export function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: readonly PlatformPermission[];
  children: ReactNode;
}) {
  const t = useTranslations('access');
  const { admin } = useSignedInSession();
  if (canAnyAdmin(admin, anyOf)) return children;
  return <EmptyState icon={<Lock className="size-7" />} title={t('forbiddenTitle')} message={t('forbiddenMessage')} />;
}

/** Permission check for buttons and actions inside a page. */
export function useCanAdmin(): (permission: PlatformPermission) => boolean {
  const { admin } = useSignedInSession();
  return (permission) => canAnyAdmin(admin, [permission]);
}

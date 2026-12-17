'use client';

import { EmptyState } from '@cumavi-pos/ui';
import { Hourglass, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { canAnyAdmin, type PlatformPermission } from '@/features/session/domain/admin-session';
import { useSignedInSession } from '@/features/session/presentation/session-provider';
import { type AdminModule, awaitsBackend } from './config';

/**
 * Renders the page only with one of the platform permissions (ADM-R4), and
 * says "Muy pronto" when its module still waits for the backend.
 */
export function RequirePermission({
  anyOf,
  module,
  children,
}: {
  anyOf: readonly PlatformPermission[];
  module?: AdminModule;
  children: ReactNode;
}) {
  const t = useTranslations('access');
  const { admin } = useSignedInSession();
  if (!canAnyAdmin(admin, anyOf)) {
    return <EmptyState icon={<Lock className="size-7" />} title={t('forbiddenTitle')} message={t('forbiddenMessage')} />;
  }
  if (module && awaitsBackend(module)) {
    return <EmptyState icon={<Hourglass className="size-7" />} title={t('comingSoonTitle')} message={t('comingSoonMessage')} />;
  }
  return children;
}

/** Permission check for buttons and actions inside a page. */
export function useCanAdmin(): (permission: PlatformPermission) => boolean {
  const { admin } = useSignedInSession();
  return (permission) => canAnyAdmin(admin, [permission]);
}

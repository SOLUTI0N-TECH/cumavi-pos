'use client';

import { EmptyState, Spinner } from '@cumavi-pos/ui';
import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSettingsTabs } from './settings-tabs';

/** /configuracion: opens the first section this role may use. */
export function SettingsIndex() {
  const t = useTranslations('panel.common');
  const router = useRouter();
  const { business } = useActiveBusiness();
  const first = useSettingsTabs()[0];

  useEffect(() => {
    if (first) router.replace(`/panel/${business.slug}/configuracion/${first.path}/`);
  }, [first, business.slug, router]);

  if (!first) {
    return <EmptyState icon={<Lock className="size-7" />} title={t('noPermissionTitle')} message={t('noPermissionMessage')} />;
  }
  return <Spinner className="mx-auto mt-10 size-7 text-secondary" />;
}

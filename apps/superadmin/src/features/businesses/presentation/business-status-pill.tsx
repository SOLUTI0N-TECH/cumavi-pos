'use client';

import type { BusinessStatus } from '@cumavi-pos/api-client';
import { StatusPill } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';

const TONES = { active: 'success', suspended: 'error', closed: 'neutral' } as const;

export function BusinessStatusPill({ status }: { status: BusinessStatus }) {
  const t = useTranslations('catalogs.businessStatus');
  return (
    <StatusPill tone={TONES[status]} dot className="whitespace-nowrap">
      {t(status)}
    </StatusPill>
  );
}

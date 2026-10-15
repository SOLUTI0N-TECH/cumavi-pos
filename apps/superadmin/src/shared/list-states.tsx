'use client';

import { Button, EmptyState, Skeleton } from '@cumavi-pos/ui';
import { CloudOff } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useErrorText } from './use-error-text';

/** Placeholder rows while a list loads. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-busy>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

/** Failed load with the backend's reason and a retry button. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations('common');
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

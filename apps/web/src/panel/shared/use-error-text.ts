'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

/**
 * Text for an error: the backend's `code` (same names as the app's
 * FailureCode) looked up in the `errors` namespace, or a generic message.
 */
export function useErrorText(): (error: unknown) => string {
  const t = useTranslations('errors');
  return useCallback(
    (error: unknown) => {
      const code = typeof error === 'string' ? error : isApiError(error) ? error.code : 'unknown';
      type ErrorKey = Parameters<typeof t>[0];
      return t.has(code as ErrorKey) ? t(code as ErrorKey) : t('unknown');
    },
    [t],
  );
}

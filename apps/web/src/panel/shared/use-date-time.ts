'use client';

import { useFormatter } from 'next-intl';
import { useCallback } from 'react';

/** "16 oct 2026, 09:15" in the business time zone (src/i18n/request.ts). */
export function useDateTime(): (iso: string, { withTime }?: { withTime?: boolean }) => string {
  const format = useFormatter();
  return useCallback(
    (iso: string, { withTime = true }: { withTime?: boolean } = {}) =>
      format.dateTime(new Date(iso), withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }),
    [format],
  );
}

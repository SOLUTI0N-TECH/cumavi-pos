'use client';

import { useFormatter, useNow } from 'next-intl';
import { useCallback } from 'react';

/** "hace 3 horas" for an ISO date, refreshed every minute. */
export function useRelativeTime(): (iso: string) => string {
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  return useCallback(
    (iso: string) => {
      // `now` ticks once a minute: something created since then is "now", not "in a few seconds".
      const date = new Date(iso);
      return format.relativeTime(date > now ? now : date, now);
    },
    [format, now],
  );
}

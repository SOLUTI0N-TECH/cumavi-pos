'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;

/**
 * Search, status and page of a list, kept in the URL (`?q=…&estado=…&pagina=…`)
 * so a filtered list can be shared or reloaded. The typed search is applied
 * after a short pause, not on every key.
 */
export function useListParams<Status extends string>(statuses: readonly Status[]) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = params.get('q') ?? '';
  const rawStatus = params.get('estado');
  const status = statuses.find((value) => value === rawStatus);
  const page = Math.max(1, Number.parseInt(params.get('pagina') ?? '1', 10) || 1);

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      const search = next.toString();
      router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const [searchText, setSearchText] = useState(q);
  useEffect(() => {
    if (searchText.trim() === q) return;
    const timer = window.setTimeout(() => update({ q: searchText.trim() || undefined, pagina: undefined }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, q, update]);

  return {
    q,
    status,
    page,
    searchText,
    setSearchText,
    setStatus: (value: Status | undefined) => update({ estado: value, pagina: undefined }),
    /** Another filter of the list (`tipo`, `orden`…); undefined when absent. */
    get: (key: string) => params.get(key) ?? undefined,
    /** Sets filters (undefined removes them) and goes back to page 1. */
    setFilters: (changes: Record<string, string | undefined>) => update({ ...changes, pagina: undefined }),
    setPage: (value: number) => update({ pagina: value > 1 ? String(value) : undefined }),
  };
}

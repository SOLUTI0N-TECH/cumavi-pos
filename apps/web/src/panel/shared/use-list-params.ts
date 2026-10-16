'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;

/**
 * Search, filters and page of a list, kept in the URL (`?q=…&pagina=…` plus
 * the list's own filters) so a filtered list can be shared or reloaded. The
 * typed search is applied after a short pause; any change goes back to page 1.
 */
export function useListParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = params.get('q') ?? '';
  const page = Math.max(1, Number.parseInt(params.get('pagina') ?? '1', 10) || 1);

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString());
      if (!('pagina' in changes)) next.delete('pagina');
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
    const timer = window.setTimeout(() => update({ q: searchText.trim() || undefined }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, q, update]);

  return {
    q,
    page,
    searchText,
    setSearchText,
    /** A filter of the list (`categoria`, `stock`…); undefined when absent. */
    get: (key: string) => params.get(key) ?? undefined,
    /** Sets filters (undefined removes them) and goes back to page 1. */
    setFilters: (changes: Record<string, string | undefined>) => update(changes),
    setPage: (value: number) => update({ pagina: value > 1 ? String(value) : undefined }),
  };
}

'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import { SessionGate } from '@/features/session/presentation/session-gate';
import { SessionProvider } from '@/features/session/presentation/session-provider';

/** Server data cache (TanStack Query) and the superadmin session. */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (failures, error) =>
              failures < 2 && !(isApiError(error) && error.status >= 400 && error.status < 500),
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <SessionGate>{children}</SessionGate>
      </SessionProvider>
    </QueryClientProvider>
  );
}

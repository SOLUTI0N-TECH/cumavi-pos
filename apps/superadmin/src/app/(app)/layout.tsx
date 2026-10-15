import type { ReactNode } from 'react';

import { AdminShell } from '@/shared/shell/admin-shell';

/** Every signed-in page: sidebar and top bar. */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}

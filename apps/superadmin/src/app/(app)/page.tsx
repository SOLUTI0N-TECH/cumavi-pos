import { HomeView } from '@/features/home/presentation/home-view';
import { AdminShell } from '@/shared/shell/admin-shell';

export default function HomePage() {
  return (
    <AdminShell>
      <HomeView />
    </AdminShell>
  );
}

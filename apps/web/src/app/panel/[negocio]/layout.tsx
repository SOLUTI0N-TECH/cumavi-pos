import { ActiveBusinessProvider } from '@/panel/features/business/presentation/active-business';
import { PanelShell } from '@/panel/shared/shell/panel-shell';

/** Everything under `/panel/<slug>`: the business, its branch and the shell. */
export default async function BusinessLayout({ children, params }: LayoutProps<'/panel/[negocio]'>) {
  const { negocio } = await params;

  return (
    <ActiveBusinessProvider slug={negocio}>
      <PanelShell>{children}</PanelShell>
    </ActiveBusinessProvider>
  );
}

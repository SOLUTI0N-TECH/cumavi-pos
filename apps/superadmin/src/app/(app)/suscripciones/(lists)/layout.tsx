import type { ReactNode } from 'react';

import { SubscriptionsLayout } from '@/features/subscriptions/presentation/subscriptions-layout';
import { RequirePermission } from '@/shared/require-permission';

/** Suscripciones (A4): subscriptions, charges and plans share the header and tabs. */
export default function SubscriptionsSectionLayout({ children }: { children: ReactNode }) {
  return (
    <RequirePermission anyOf={['platform.subscriptions.view', 'platform.plans.manage']} module="subscriptions">
      <SubscriptionsLayout>{children}</SubscriptionsLayout>
    </RequirePermission>
  );
}

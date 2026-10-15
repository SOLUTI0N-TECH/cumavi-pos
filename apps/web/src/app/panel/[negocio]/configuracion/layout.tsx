import type { ReactNode } from 'react';

import { SettingsLayout } from '@/panel/features/settings/presentation/settings-tabs';

/** Configuración (N1): business, preferences, branches and cash registers, roles. */
export default function SettingsSectionLayout({ children }: { children: ReactNode }) {
  return <SettingsLayout>{children}</SettingsLayout>;
}

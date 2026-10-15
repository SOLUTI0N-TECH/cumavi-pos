import type { Metadata } from 'next';
import { connection } from 'next/server';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';

import { PANEL_NAMESPACES, pickMessages } from '@/i18n/namespaces';
import { PanelProviders } from '@/panel/shared/providers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.metadata');
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('description'),
    robots: { index: false, follow: false },
  };
}

/** Business panel (docs/paneles/panel-negocio.md). Never prerendered: see below. */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  // Render per request, so Next can put the CSP nonce from src/proxy.ts on its scripts.
  await connection();
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={pickMessages(messages, PANEL_NAMESPACES)}>
      <PanelProviders>{children}</PanelProviders>
      <Toaster
        position="top-center"
        toastOptions={{
          className: '!rounded-xl !font-sans !text-[15px]',
        }}
      />
    </NextIntlClientProvider>
  );
}

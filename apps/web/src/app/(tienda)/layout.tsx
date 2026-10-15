import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';

import { pickMessages, STORE_NAMESPACES } from '@/i18n/namespaces';

/** Public store: directory, catalog, product, order. */
export default async function StoreAreaLayout({ children }: { children: ReactNode }) {
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={pickMessages(messages, STORE_NAMESPACES)}>
      {children}
      <Toaster
        position="top-center"
        toastOptions={{
          className: '!rounded-xl !font-sans !text-[15px]',
        }}
      />
    </NextIntlClientProvider>
  );
}

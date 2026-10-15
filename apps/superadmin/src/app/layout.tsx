import type { Metadata, Viewport } from 'next';
import { Outfit } from 'next/font/google';
import { connection } from 'next/server';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';

import { Providers } from '@/shared/providers';

import './globals.css';

/** Same typeface as the POS app. */
const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('description'),
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: '#292526',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render per request, so Next can put the CSP nonce from src/proxy.ts on its scripts.
  await connection();
  const locale = await getLocale();

  return (
    <html lang={locale} className={outfit.variable}>
      <body className="min-h-dvh">
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
          <Toaster
            position="top-center"
            toastOptions={{
              className: '!rounded-xl !font-sans !text-[15px]',
            }}
          />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

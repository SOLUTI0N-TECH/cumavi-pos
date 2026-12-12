import type { Metadata, Viewport } from 'next';
import { Outfit } from 'next/font/google';
import { getLocale, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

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
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3001'),
    title: { default: t('directoryTitle'), template: `%s` },
    description: t('directoryDescription'),
    applicationName: t('siteName'),
  };
}

export const viewport: Viewport = {
  themeColor: '#292526',
};

/**
 * Shared by the store (`(tienda)`) and the business panel (`panel`). Each area
 * adds its own providers in its layout, so store pages never load panel code
 * (docs/paneles/README.md §7, PAN-S5).
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={outfit.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}

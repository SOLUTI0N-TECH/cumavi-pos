import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SignInView } from '@/panel/features/session/presentation/sign-in-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.signIn');
  return { title: t('title') };
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInView />
    </Suspense>
  );
}

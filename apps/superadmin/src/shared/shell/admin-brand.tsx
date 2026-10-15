import { cn } from '@cumavi-pos/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HOME_PATH } from '../session-routes';

/** "CUMAVI · Plataforma" mark: violet tag, to tell it apart from the business panel. */
export function AdminBrand({ className }: { className?: string }) {
  const t = useTranslations();
  return (
    <Link href={HOME_PATH} className={cn('flex items-center gap-2.5', className)}>
      <span
        aria-hidden
        className="flex size-9 items-center justify-center rounded-xl bg-ink text-lg font-bold text-white"
      >
        C
      </span>
      <span className="text-lg font-bold tracking-tight">{t('brand')}</span>
      <span className="rounded-full bg-violet-surface px-2.5 py-0.5 text-xs font-semibold text-violet-text">
        {t('brandTag')}
      </span>
    </Link>
  );
}

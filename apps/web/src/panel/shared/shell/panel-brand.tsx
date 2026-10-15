import { cn } from '@cumavi-pos/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { PANEL_HOME_PATH } from '../session-routes';

/** "CUMAVI · Panel" mark, linking to the business list. */
export function PanelBrand({ className }: { className?: string }) {
  const t = useTranslations('panel');
  return (
    <Link href={PANEL_HOME_PATH} className={cn('flex items-center gap-2.5', className)}>
      <span
        aria-hidden
        className="flex size-9 items-center justify-center rounded-xl bg-ink text-lg font-bold text-white"
      >
        C
      </span>
      <span className="text-lg font-bold tracking-tight">{t('brand')}</span>
      <span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-semibold text-secondary">
        {t('brandTag')}
      </span>
    </Link>
  );
}

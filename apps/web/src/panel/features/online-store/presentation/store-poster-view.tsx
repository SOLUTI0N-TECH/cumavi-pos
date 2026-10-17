'use client';

import { Button, Chip, cn } from '@cumavi-pos/ui';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { QrCode } from '@/panel/shared/qr-code';
import { useOnlineStore, useStoreUrl } from './use-online-store';

type Format = 'a4' | 'a5';

/** "Escanea y pide": a poster with the store's QR for the counter or the window. */
export function StorePosterView() {
  const t = useTranslations('panel.onlineStore.posterPage');
  const { business } = useActiveBusiness();
  const store = useOnlineStore();
  const url = useStoreUrl();
  const [format, setFormat] = useState<Format>('a4');

  return (
    <RequirePermission anyOf={['store.settings']}>
      <style>{`@page { size: ${format === 'a4' ? 'A4' : 'A5'}; margin: 0; }`}</style>
      <div className="mb-5 flex flex-col gap-3 print:hidden">
        <Link
          href={`/panel/${business.slug}/tienda-en-linea/`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-2" role="group" aria-label={t('format')}>
            {(['a4', 'a5'] as const).map((value) => (
              <Chip key={value} className="h-9 text-sm" selected={format === value} onClick={() => setFormat(value)}>
                {t(`formats.${value}`)}
              </Chip>
            ))}
          </div>
          <div className="flex-1" />
          <Button size="sm" onClick={() => window.print()} disabled={!url.startsWith('http')}>
            <Printer className="size-4" />
            {t('print')}
          </Button>
        </div>
      </div>
      {store.isPending ? (
        <PageSkeleton blocks={1} />
      ) : store.isError ? (
        <LoadError error={store.error} onRetry={() => store.refetch()} />
      ) : (
        <article
          className={cn(
            'mx-auto flex flex-col items-center justify-between bg-white text-center text-black shadow-sm print:shadow-none',
            format === 'a4' ? 'aspect-[210/297] w-full max-w-[210mm] p-[18mm]' : 'aspect-[148/210] w-full max-w-[148mm] p-[12mm]',
          )}
        >
          <header className="flex flex-col items-center gap-2">
            <h1 className={cn('font-bold tracking-tight', format === 'a4' ? 'text-5xl' : 'text-3xl')}>{business.name}</h1>
            {store.data.tagline && <p className={format === 'a4' ? 'text-xl' : 'text-base'}>{store.data.tagline}</p>}
          </header>
          <div className="flex w-full flex-col items-center gap-4">
            <p className={cn('font-bold', format === 'a4' ? 'text-4xl' : 'text-2xl')}>{t('headline')}</p>
            {url.startsWith('http') && (
              <QrCode value={url} label={t('qrLabel', { url })} className={format === 'a4' ? 'w-[110mm]' : 'w-[80mm]'} />
            )}
            <p className={cn('font-semibold', format === 'a4' ? 'text-2xl' : 'text-lg')}>{url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</p>
          </div>
          <footer className="flex flex-col items-center gap-1">
            <p className={format === 'a4' ? 'text-lg' : 'text-sm'}>{t('steps')}</p>
            {store.data.whatsapp && (
              <p className={cn('font-semibold', format === 'a4' ? 'text-lg' : 'text-sm')}>
                {t('whatsapp', { phone: formatPhone(store.data.whatsapp) })}
              </p>
            )}
          </footer>
        </article>
      )}
    </RequirePermission>
  );
}

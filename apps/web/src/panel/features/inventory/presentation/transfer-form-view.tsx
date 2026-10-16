'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import { Button, Card, CardHeader, EmptyState, Field, StatusPill, Textarea } from '@cumavi-pos/ui';
import { ArrowLeft, MapPin, PackageSearch } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { SelectField } from '@/panel/shared/form-fields';
import { RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { addLine, type LineDraft, linesToTransfer, totalUnits, validateLines } from '../domain/stock-lines';
import { LinesTable } from './stock-entry-view';
import { useInventoryMutations } from './use-inventory';
import { VariantPicker } from './variant-picker';

/** Nueva transferencia from the active branch: a draft, or created and sent at once. */
export function TransferFormView() {
  return (
    <RequirePermission anyOf={['stock.transfer_send']}>
      <TransferForm />
    </RequirePermission>
  );
}

function TransferForm() {
  const t = useTranslations('panel.inventory.transferForm');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business, branch } = useActiveBusiness();
  const branches = useBranches();
  const { createTransfer, sendTransfer } = useInventoryMutations();
  const destinations = (branches.data ?? []).filter((candidate) => candidate.isActive && candidate.id !== branch?.id);
  const [toBranchId, setToBranchId] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'send' | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => uuidv7());
  const base = `/panel/${business.slug}/inventario/transferencias/`;
  const destination = toBranchId || (destinations.length === 1 ? destinations[0]!.id : '');

  const errors = useMemo(() => (submitted ? validateLines('transfer', lines) : {}), [lines, submitted]);

  useEffect(() => {
    if (lines.length === 0 || busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [lines.length, busy]);

  async function save(send: boolean) {
    setSubmitted(true);
    if (!destination || Object.keys(validateLines('transfer', lines)).length > 0) {
      toast.error(t('fixErrors'));
      return;
    }
    setBusy(send ? 'send' : 'draft');
    let createdId: string | null = null;
    try {
      const created = await createTransfer.mutateAsync({
        input: linesToTransfer(destination, lines, note),
        idempotencyKey,
      });
      createdId = created.id;
      if (send) await sendTransfer.mutateAsync(created.id);
      toast.success(t(send ? 'sent' : 'saved', { number: created.number }));
      router.push(`${base}${created.id}/`);
    } catch (error) {
      if (createdId) {
        // The draft exists; sending failed (e.g. stock sold meanwhile). Open it to fix and send.
        toast.error(errorText(error));
        router.push(`${base}${createdId}/`);
        return;
      }
      if (!isApiError(error) || error.status < 500) setIdempotencyKey(uuidv7());
      toast.error(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  if (!branch) {
    return <EmptyState icon={<MapPin className="size-7" />} title={t('noBranchTitle')} message={t('noBranchMessage')} />;
  }

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-col gap-1">
        <Link href={base} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{t('title')}</h1>
          <StatusPill tone="info">
            <MapPin className="size-3.5" />
            {t('from', { branch: branch.name })}
          </StatusPill>
        </div>
        <p className="text-[15px] text-secondary">{t('description')}</p>
      </div>

      <Card>
        <SelectField
          id="transfer-destination"
          label={t('destination')}
          value={destination}
          error={submitted && !destination ? 'transferDestinationRequired' : undefined}
          hint={destinations.length === 0 && branches.data ? t('noDestinations') : undefined}
          onChange={(event) => setToBranchId(event.target.value)}
          className="max-w-md"
        >
          <option value="" disabled>
            {t('chooseDestination')}
          </option>
          {destinations.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </SelectField>
      </Card>

      <Card className="overflow-visible">
        <CardHeader title={t('linesTitle')} />
        <VariantPicker autoFocus={false} onPick={(row) => setLines(addLine(lines, row, uuidv7))} />
        {lines.length === 0 ? (
          <EmptyState
            className="mt-4"
            dashed
            icon={<PackageSearch className="size-7" />}
            title={t('emptyTitle')}
            message={t('emptyMessage')}
          />
        ) : (
          <LinesTable kind="transfer" lines={lines} errors={errors} includeCost={false} onChange={setLines} />
        )}
        {errors.lines && (
          <p role="alert" className="mt-3 text-[13px] text-error-text">
            {t('emptyTitle')}
          </p>
        )}
      </Card>

      <Card>
        <Field htmlFor="transfer-note" label={t('note')} hint={t('noteHint')}>
          <Textarea id="transfer-note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <span className="mr-auto text-sm text-secondary">{t('summary', { lines: lines.length, units: totalUnits(lines) })}</span>
          <Link href={base} className="text-sm font-semibold text-secondary hover:text-primary">
            {common('cancel')}
          </Link>
          <Button variant="secondary" loading={busy === 'draft'} disabled={busy !== null} onClick={() => save(false)}>
            {t('saveDraft')}
          </Button>
          <Button loading={busy === 'send'} disabled={busy !== null} onClick={() => save(true)}>
            {t('send')}
          </Button>
        </div>
      </div>
    </div>
  );
}

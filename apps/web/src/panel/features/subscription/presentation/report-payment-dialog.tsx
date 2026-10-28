'use client';

import { Button, Dialog, Field, fieldMessageId, Input, Select, Textarea } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { ImagePlus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useErrorText } from '@/panel/shared/use-error-text';
import {
  type BusinessSubscription,
  MAX_PROOF_BYTES,
  NOTE_MAX,
  PROOF_TYPES,
  REFERENCE_MAX,
  REPORT_METHODS,
  REPORT_PERIODS,
  type ReportMethod,
  reportAmount,
  reportProblem,
} from '../domain/subscription';
import { useReportPayment } from './use-subscription';

/** BN30: "Ya pagué" with the months, the method, the reference and the photo of the receipt. */
export function ReportPaymentDialog({ subscription, onClose }: { subscription: BusinessSubscription; onClose: () => void }) {
  const t = useTranslations('panel.subscription.reportDialog');
  const methods = useTranslations('panel.subscription.methods');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const report = useReportPayment();
  const [periods, setPeriods] = useState<number>(subscription.pendingInvoice?.periods ?? 1);
  const [method, setMethod] = useState<ReportMethod>('qr');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function pickProof(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!PROOF_TYPES.includes(file.type)) return void setError(errorText('invalidProofType'));
    if (file.size > MAX_PROOF_BYTES) return void setError(errorText('proofTooLarge'));
    setError(null);
    setProof(file);
    setPreview(URL.createObjectURL(file));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = { periods, method, reference: reference.trim() || null, note: note.trim() || null, proof };
    const problem = reportProblem(input);
    if (problem) return setError(errorText(problem));
    setError(null);
    try {
      await report.mutateAsync(input);
      toast.success(t('sent'));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !report.isPending && onClose()} title={t('title')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('message')}</p>
        <Field htmlFor="report-periods" label={t('periods')}>
          <Select id="report-periods" value={periods} onChange={(event) => setPeriods(Number(event.target.value))}>
            {REPORT_PERIODS.map((count) => (
              <option key={count} value={count}>
                {t('periodOption', { months: count * subscription.plan.intervalMonths, amount: formatMoney(reportAmount(subscription, count)) })}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="report-method" label={t('method')}>
          <Select id="report-method" value={method} onChange={(event) => setMethod(event.target.value as ReportMethod)}>
            {REPORT_METHODS.map((value) => (
              <option key={value} value={value}>
                {methods(value)}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="report-reference" label={t('reference')} hint={t('referenceHint')}>
          <Input
            id="report-reference"
            maxLength={REFERENCE_MAX}
            autoComplete="off"
            value={reference}
            aria-describedby={fieldMessageId('report-reference')}
            onChange={(event) => setReference(event.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t('proof')}</span>
          {preview ? (
            <div className="flex items-start gap-3">
              {/* A local preview of the photo before it is sent. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt={t('proofAlt')} className="h-32 w-auto max-w-[60%] rounded-xl border border-divider object-contain" />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setProof(null);
                  setPreview(null);
                }}
              >
                <X className="size-4" />
                {t('removeProof')}
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" className="self-start" onClick={() => fileInput.current?.click()}>
              <ImagePlus className="size-4" />
              {t('addProof')}
            </Button>
          )}
          <span className="text-[13px] text-secondary">{t('proofHint')}</span>
          <input ref={fileInput} type="file" accept={PROOF_TYPES.join(',')} hidden onChange={pickProof} />
        </div>
        <Field htmlFor="report-note" label={t('note')} hint={t('noteHint')}>
          <Textarea id="report-note" rows={2} maxLength={NOTE_MAX} value={note} aria-describedby={fieldMessageId('report-note')} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={report.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={report.isPending}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

'use client';

import { Avatar, Button, Card, CardHeader, Field, fieldMessageId, Skeleton, Textarea } from '@cumavi-pos/ui';
import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { useErrorText } from '@/shared/use-error-text';
import { NOTE_MAX } from '../domain/registration';
import { useAddNote, useBusinessNotes } from './use-businesses';

/** BP7: follow-up of the Cumavi team on a business; only the team sees it. */
export function BusinessNotes({ businessId, className }: { businessId: string; className?: string }) {
  const t = useTranslations('notes');
  const format = useFormatter();
  const can = useCanAdmin();
  const errorText = useErrorText();
  const notes = useBusinessNotes(businessId);
  const add = useAddNote(businessId);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const manage = can('platform.businesses.manage');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return setError(errorText('noteRequired'));
    try {
      await add.mutateAsync(text);
      setText('');
      setError(null);
      toast.success(t('added'));
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Card className={className}>
      <CardHeader title={t('title')} description={t('hint')} />
      {manage && (
        <form className="mb-4 flex flex-col gap-2" onSubmit={submit} noValidate>
          <Field htmlFor="business-note" label={t('label')} error={error ?? undefined}>
            <Textarea
              id="business-note"
              rows={2}
              maxLength={NOTE_MAX}
              placeholder={t('placeholder')}
              value={text}
              invalid={Boolean(error)}
              aria-describedby={fieldMessageId('business-note')}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <div className="flex justify-end">
            <Button size="sm" type="submit" loading={add.isPending}>
              {t('add')}
            </Button>
          </div>
        </form>
      )}
      {notes.isPending ? (
        <Skeleton className="h-16 w-full rounded-xl" />
      ) : notes.isError ? (
        <LoadError error={notes.error} onRetry={() => notes.refetch()} />
      ) : notes.data.length === 0 ? (
        <p className="text-sm text-secondary">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {notes.data.map((note) => (
            <li key={note.id} className="flex gap-3 py-3">
              <Avatar name={note.authorName} size="sm" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-[15px] whitespace-pre-line">{note.text}</p>
                <p className="text-[13px] text-secondary">
                  {t('byline', {
                    name: note.authorName,
                    date: format.dateTime(new Date(note.createdAt), { dateStyle: 'medium', timeStyle: 'short' }),
                  })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

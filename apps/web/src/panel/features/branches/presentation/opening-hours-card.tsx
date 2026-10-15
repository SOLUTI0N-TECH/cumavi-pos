'use client';

import { Button, Card, CardHeader, cn, Input } from '@cumavi-pos/ui';
import { CopyCheck, Plus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useErrorText } from '@/panel/shared/use-error-text';
import { type OpeningHoursRange, openingHoursProblems, sortOpeningHours, WEEKDAYS } from '../domain/branch';
import { useBranchMutations } from './use-branches';

interface EditableRange extends OpeningHoursRange {
  key: number;
}

let nextKey = 0;
const withKey = (range: OpeningHoursRange): EditableRange => ({
  // Postgres `time` may come as HH:mm:ss; the inputs use HH:mm.
  ...range,
  opens: range.opens.slice(0, 5),
  closes: range.closes.slice(0, 5),
  key: (nextKey += 1),
});

/** Weekly schedule with several ranges per day (SUC-R5), saved as a whole. */
export function OpeningHoursCard({
  branchId,
  hours,
  editable,
}: {
  branchId: string;
  hours: OpeningHoursRange[];
  editable: boolean;
}) {
  const t = useTranslations('panel.branches');
  const days = useTranslations('panel.catalogs.weekdays');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { setOpeningHours } = useBranchMutations();
  const initial = useMemo(() => sortOpeningHours(hours).map(withKey), [hours]);
  const [ranges, setRanges] = useState<EditableRange[]>(initial);
  const problems = openingHoursProblems(ranges);
  const dirty = JSON.stringify(strip(ranges)) !== JSON.stringify(strip(initial));

  function addRange(weekday: number) {
    const sameDay = ranges.filter((range) => range.weekday === weekday);
    const last = sameDay.at(-1);
    const opens = last && last.closes < '22:00' ? addHour(last.closes) : '09:00';
    setRanges([...ranges, withKey({ weekday, opens, closes: opens < '18:00' ? '18:00' : '23:59' })]);
  }

  function change(key: number, field: 'opens' | 'closes', value: string) {
    setRanges(ranges.map((range) => (range.key === key ? { ...range, [field]: value } : range)));
  }

  function copyMondayToWeekdays() {
    const monday = ranges.filter((range) => range.weekday === 1);
    const others = ranges.filter((range) => range.weekday > 5);
    const copies = [2, 3, 4, 5].flatMap((weekday) => monday.map((range) => withKey({ ...range, weekday })));
    setRanges([...monday, ...copies, ...others]);
  }

  async function save() {
    try {
      const saved = await setOpeningHours.mutateAsync({ id: branchId, ranges: strip(ranges) });
      setRanges(saved.map(withKey));
      toast.success(t('hoursSaved'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader
        title={t('hoursTitle')}
        description={t('hoursDescription')}
        action={
          editable && ranges.some((range) => range.weekday === 1) ? (
            <Button size="sm" variant="ghost" onClick={copyMondayToWeekdays}>
              <CopyCheck className="size-4" />
              <span className="hidden sm:inline">{t('copyToWeek')}</span>
            </Button>
          ) : undefined
        }
      />
      <ul className="flex flex-col divide-y divide-divider-soft">
        {WEEKDAYS.map((weekday) => {
          const dayRanges = ranges.filter((range) => range.weekday === weekday);
          return (
            <li key={weekday} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
              <span className="w-28 shrink-0 pt-2 font-semibold">{days(String(weekday) as '1')}</span>
              <div className="flex flex-1 flex-col gap-2">
                {dayRanges.length === 0 && <span className="pt-2 text-[15px] text-placeholder">{t('closed')}</span>}
                {dayRanges.map((range) => {
                  const problem = problems.get(ranges.indexOf(range));
                  return (
                    <div key={range.key} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Input
                          type="time"
                          aria-label={`${t('opens')} · ${days(String(weekday) as '1')}`}
                          value={range.opens}
                          invalid={Boolean(problem)}
                          disabled={!editable}
                          className="h-10 w-36"
                          onChange={(event) => change(range.key, 'opens', event.target.value)}
                        />
                        <span className="text-secondary">–</span>
                        <Input
                          type="time"
                          aria-label={`${t('closes')} · ${days(String(weekday) as '1')}`}
                          value={range.closes}
                          invalid={Boolean(problem)}
                          disabled={!editable}
                          className="h-10 w-36"
                          onChange={(event) => change(range.key, 'closes', event.target.value)}
                        />
                        {editable && (
                          <button
                            type="button"
                            aria-label={t('removeRange', { day: days(String(weekday) as '1') })}
                            onClick={() => setRanges(ranges.filter((candidate) => candidate.key !== range.key))}
                            className="flex size-9 items-center justify-center rounded-md text-secondary transition hover:bg-surface-muted"
                          >
                            <X className="size-4" />
                          </button>
                        )}
                      </div>
                      {problem && (
                        <p role="alert" className="text-[13px] text-error-text">
                          {t(`hoursProblems.${problem}`)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {editable && (
                <Button size="sm" variant="ghost" className={cn('self-start')} onClick={() => addRange(weekday)}>
                  <Plus className="size-4" />
                  {t('addRange')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {editable && (
        <div className="mt-4 flex justify-end gap-2">
          {dirty && (
            <Button variant="ghost" onClick={() => setRanges(initial)} disabled={setOpeningHours.isPending}>
              {common('discard')}
            </Button>
          )}
          <Button onClick={save} loading={setOpeningHours.isPending} disabled={!dirty || problems.size > 0}>
            {common('save')}
          </Button>
        </div>
      )}
    </Card>
  );
}

function strip(ranges: EditableRange[]): OpeningHoursRange[] {
  return sortOpeningHours(ranges.map(({ weekday, opens, closes }) => ({ weekday, opens, closes })));
}

/** `14:30` → `15:30`, capped at 23:00. */
function addHour(time: string): string {
  const hour = Math.min(Number(time.slice(0, 2)) + 1, 23);
  return `${String(hour).padStart(2, '0')}${time.slice(2)}`;
}

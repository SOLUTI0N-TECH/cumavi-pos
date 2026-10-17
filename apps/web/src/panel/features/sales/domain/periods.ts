// Periods of the Inicio dashboard, in Bolivian dates (`YYYY-MM-DD`, inclusive).

export type Period = 'today' | 'week' | 'month';

export const PERIODS: readonly Period[] = ['today', 'week', 'month'];

export interface PeriodRange {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
}

const day = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

/**
 * Today vs yesterday; the last 7 days vs the 7 before; this month so far vs
 * the same days of last month. `today` is a Bolivian date.
 */
export function periodRange(period: Period, today: string): PeriodRange {
  const date = new Date(`${today}T00:00:00Z`);
  if (period === 'today') {
    const yesterday = day(addDays(date, -1));
    return { from: today, to: today, previousFrom: yesterday, previousTo: yesterday };
  }
  if (period === 'week') {
    return {
      from: day(addDays(date, -6)),
      to: today,
      previousFrom: day(addDays(date, -13)),
      previousTo: day(addDays(date, -7)),
    };
  }
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const previousFirst = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
  const previousLast = addDays(first, -1);
  const sameDay = new Date(Date.UTC(previousFirst.getUTCFullYear(), previousFirst.getUTCMonth(), date.getUTCDate()));
  return {
    from: day(first),
    to: today,
    previousFrom: day(previousFirst),
    previousTo: day(sameDay > previousLast ? previousLast : sameDay),
  };
}

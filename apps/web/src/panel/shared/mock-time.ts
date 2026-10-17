import { BOLIVIA_OFFSET_HOURS } from './dates';

export { boliviaDate } from './dates';

// Times of the demo data in Bolivia.

const DAY = 24 * 60 * 60 * 1000;

/** ISO time of `hour:minute` in Bolivia, `daysAgo` days before today (Bolivian date). */
export function boliviaTime(hour: number, minute = 0, daysAgo = 0, now = Date.now()): string {
  const local = new Date(now - BOLIVIA_OFFSET_HOURS * 60 * 60 * 1000 - daysAgo * DAY);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour + BOLIVIA_OFFSET_HOURS, minute),
  ).toISOString();
}

/**
 * Opening time of a demo register open today: `hour:minute`, or two hours ago
 * when that is still ahead (the demo opened early in the morning).
 */
export function openedToday(hour: number, minute = 0, now = Date.now()): string {
  const planned = boliviaTime(hour, minute, 0, now);
  const latest = now - 2 * 60 * 60 * 1000;
  return new Date(Math.min(new Date(planned).getTime(), latest)).toISOString();
}

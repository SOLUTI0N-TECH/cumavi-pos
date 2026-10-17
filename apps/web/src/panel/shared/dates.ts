// Dates of the business in Bolivia (UTC−4 all year, no daylight saving).

export const BOLIVIA_OFFSET_HOURS = 4;
const DAY = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` of an ISO time in Bolivia. */
export function boliviaDate(iso: string): string {
  return new Date(new Date(iso).getTime() - BOLIVIA_OFFSET_HOURS * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Today in Bolivia, `daysAgo` days back. */
export function boliviaToday(daysAgo = 0, now = Date.now()): string {
  return boliviaDate(new Date(now - daysAgo * DAY).toISOString());
}

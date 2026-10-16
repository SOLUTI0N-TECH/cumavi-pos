// Times of the demo data in Bolivia (UTC−4 all year, no daylight saving).

const BOLIVIA_OFFSET_HOURS = 4;
const DAY = 24 * 60 * 60 * 1000;

/** ISO time of `hour:minute` in Bolivia, `daysAgo` days before today (Bolivian date). */
export function boliviaTime(hour: number, minute = 0, daysAgo = 0, now = Date.now()): string {
  const local = new Date(now - BOLIVIA_OFFSET_HOURS * 60 * 60 * 1000 - daysAgo * DAY);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour + BOLIVIA_OFFSET_HOURS, minute),
  ).toISOString();
}

/** `YYYY-MM-DD` of an ISO time in Bolivia. */
export function boliviaDate(iso: string): string {
  return new Date(new Date(iso).getTime() - BOLIVIA_OFFSET_HOURS * 60 * 60 * 1000).toISOString().slice(0, 10);
}

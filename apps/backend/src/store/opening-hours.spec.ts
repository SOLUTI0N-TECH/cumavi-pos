import { isOpenAt, localClock } from './opening-hours';

describe('opening hours', () => {
  const hours = [{ weekday: 2, opens: '09:00:00', closes: '20:00:00' }];

  it('reads the local clock of the business', () => {
    // 2026-10-13 (martes) 13:30 UTC = 09:30 en La Paz (UTC−4).
    expect(
      localClock(new Date('2026-10-13T13:30:00Z'), 'America/La_Paz'),
    ).toEqual({ weekday: 2, minutes: 9 * 60 + 30 });
  });

  it('is open only inside a range of that weekday', () => {
    const at = (iso: string) =>
      isOpenAt(hours, new Date(iso), 'America/La_Paz');
    expect(at('2026-10-13T13:30:00Z')).toBe(true);
    expect(at('2026-10-13T12:59:00Z')).toBe(false);
    expect(at('2026-10-14T00:00:00Z')).toBe(false); // 20:00, ya cerró
    expect(at('2026-10-14T13:30:00Z')).toBe(false); // miércoles
    expect(isOpenAt([], new Date(), 'America/La_Paz')).toBe(false);
  });
});

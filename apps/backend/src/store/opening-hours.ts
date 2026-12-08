/** Horario de una sucursal: día ISO (1 = lunes) y horas `HH:mm[:ss]`. */
export interface HoursRange {
  weekday: number;
  opens: string;
  closes: string;
}

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Día ISO y minutos desde medianoche en la zona horaria del negocio. */
export function localClock(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const weekday =
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) +
    1;
  return { weekday, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** Sin horario cargado se considera cerrado (igual que la app). */
export function isOpenAt(
  hours: HoursRange[],
  now: Date,
  timeZone: string,
): boolean {
  const clock = localClock(now, timeZone);
  return hours.some(
    (range) =>
      range.weekday === clock.weekday &&
      minutes(range.opens) <= clock.minutes &&
      clock.minutes < minutes(range.closes),
  );
}

export const hhmm = (time: string) => time.slice(0, 5);

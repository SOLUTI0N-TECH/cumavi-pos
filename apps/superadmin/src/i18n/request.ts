import { getRequestConfig } from 'next-intl/server';

/** Spanish (Bolivia) only, like the store and the business panel. */
export const defaultLocale = 'es';
export const timeZone = 'America/La_Paz';

export default getRequestConfig(async () => ({
  locale: defaultLocale,
  timeZone,
  messages: (await import(`../../messages/${defaultLocale}.json`)).default,
}));

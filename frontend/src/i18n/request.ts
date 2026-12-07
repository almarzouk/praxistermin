import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

export const LOCALES = ['de', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** German first; English only when chosen. The choice is kept in a technically necessary cookie, so no consent banner is needed. */
export default getRequestConfig(async () => {
  const fromCookie = (await cookies()).get('locale')?.value;
  const locale: Locale = fromCookie === 'en' ? 'en' : 'de';
  return {
    locale,
    timeZone: 'Europe/Berlin',
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});

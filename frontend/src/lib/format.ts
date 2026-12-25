import { DateTime } from 'luxon';

export const TZ = 'Europe/Berlin';

const dt = (v: string | Date) => (typeof v === 'string' ? DateTime.fromISO(v) : DateTime.fromJSDate(v)).setZone(TZ);

export const fmt = {
  date: (v: string | Date, locale = 'de') => dt(v).setLocale(locale === 'en' ? 'en-GB' : 'de-DE').toFormat('dd.MM.yyyy'),
  dateLong: (v: string | Date, locale = 'de') => dt(v).setLocale(locale === 'en' ? 'en-GB' : 'de-DE').toFormat('cccc, d. LLLL yyyy'),
  dateShort: (v: string | Date, locale = 'de') => dt(v).setLocale(locale === 'en' ? 'en-GB' : 'de-DE').toFormat('ccc d. LLL'),
  /** "Dienstag, 22. Dezember", for dates that are close enough to need no year. */
  dayName: (v: string | Date, locale = 'de') => dt(v).setLocale(locale === 'en' ? 'en-GB' : 'de-DE').toFormat(locale === 'en' ? 'cccc, d LLLL' : 'cccc, d. LLLL'),
  weekday: (v: string | Date, locale = 'de') => dt(v).setLocale(locale === 'en' ? 'en-GB' : 'de-DE').toFormat(locale === 'en' ? 'cccc, d' : 'cccc, d.'),
  dayMonth: (v: string | Date) => dt(v).toFormat('d.M.'),
  time: (v: string | Date) => dt(v).toFormat('HH:mm'),
  dateTime: (v: string | Date, locale = 'de') => `${fmt.date(v, locale)} ${dt(v).toFormat('HH:mm')}`,
  isoDate: (v: string | Date) => dt(v).toISODate()!,
  birth: (iso: string) => DateTime.fromISO(iso).toFormat('dd.MM.yyyy'),
  percent: (x: number, locale = 'de') => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'de-DE', { style: 'percent', maximumFractionDigits: 1 }).format(x),
  percentRound: (x: number, locale = 'de') => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'de-DE', { style: 'percent', maximumFractionDigits: 0 }).format(x),
  number: (x: number, locale = 'de') => new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'de-DE').format(x),
};

export const today = () => DateTime.now().setZone(TZ).toISODate()!;
export const addDays = (iso: string, n: number) => DateTime.fromISO(iso, { zone: TZ }).plus({ days: n }).toISODate()!;
export const startOfWeek = (iso: string) => DateTime.fromISO(iso, { zone: TZ }).startOf('week').toISODate()!;
export const age = (birth: string) => Math.floor(DateTime.now().diff(DateTime.fromISO(birth), 'years').years);
export const minutesOfDay = (v: string) => {
  const d = dt(v);
  return d.hour * 60 + d.minute;
};

/** Wall-clock date + time in Berlin to an ISO instant, independent of the browser's time zone. */
export const berlinISO = (date: string, time: string) => DateTime.fromISO(`${date}T${time}`, { zone: TZ }).toISO()!;

export const channelName = (c: string) => (c === 'email' ? 'E-Mail' : c.toUpperCase());

/** Text colour with sufficient contrast (WCAG) on a solid hex background. */
export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0638 ? "#ffffff" : "#0f172a";
}

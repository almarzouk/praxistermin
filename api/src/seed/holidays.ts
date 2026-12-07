/** German public holidays per Bundesland, computed (Gauss Easter formula), so no external API is needed. */
const STATES = ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'] as const;
export const STATE_NAMES: Record<string, string> = {
  BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen', MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland', SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen',
};

function easter(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function holidaysFor(state: string, year: number): { date: string; name: string }[] {
  const e = easter(year);
  const list = [
    { date: `${year}-01-01`, name: 'Neujahr' },
    { date: iso(plus(e, -2)), name: 'Karfreitag' },
    { date: iso(plus(e, 1)), name: 'Ostermontag' },
    { date: `${year}-05-01`, name: 'Tag der Arbeit' },
    { date: iso(plus(e, 39)), name: 'Christi Himmelfahrt' },
    { date: iso(plus(e, 50)), name: 'Pfingstmontag' },
    { date: `${year}-10-03`, name: 'Tag der Deutschen Einheit' },
    { date: `${year}-12-25`, name: '1. Weihnachtstag' },
    { date: `${year}-12-26`, name: '2. Weihnachtstag' },
  ];
  if (['BW', 'BY', 'ST'].includes(state)) list.push({ date: `${year}-01-06`, name: 'Heilige Drei Könige' });
  if (['BE', 'MV'].includes(state)) list.push({ date: `${year}-03-08`, name: 'Internationaler Frauentag' });
  if (['BW', 'BY', 'HE', 'NW', 'RP', 'SL'].includes(state)) list.push({ date: iso(plus(e, 60)), name: 'Fronleichnam' });
  if (['SL'].includes(state)) list.push({ date: `${year}-08-15`, name: 'Mariä Himmelfahrt' });
  if (['TH'].includes(state)) list.push({ date: `${year}-09-20`, name: 'Weltkindertag' });
  if (['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH'].includes(state)) list.push({ date: `${year}-10-31`, name: 'Reformationstag' });
  if (['BW', 'BY', 'NW', 'RP', 'SL'].includes(state)) list.push({ date: `${year}-11-01`, name: 'Allerheiligen' });
  if (state === 'SN') {
    const nov23 = new Date(Date.UTC(year, 10, 23));
    const back = ((nov23.getUTCDay() - 3 + 7) % 7) || 7; // Wednesday before 23 Nov
    list.push({ date: iso(plus(nov23, -back)), name: 'Buß- und Bettag' });
  }
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export { STATES };

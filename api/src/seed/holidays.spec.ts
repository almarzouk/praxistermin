import { holidaysFor } from './holidays.js';

describe('holidaysFor', () => {
  it('computes Easter-based holidays', () => {
    const ni = holidaysFor('NI', 2027).map((h) => h.date);
    expect(ni).toContain('2027-03-26'); // Karfreitag
    expect(ni).toContain('2027-03-29'); // Ostermontag
    expect(ni).toContain('2027-05-06'); // Himmelfahrt
    expect(ni).toContain('2027-10-31'); // Reformationstag in Niedersachsen
    expect(ni).not.toContain('2027-11-01');
  });
  it('knows state specific days', () => {
    expect(holidaysFor('BY', 2026).map((h) => h.name)).toContain('Fronleichnam');
    expect(holidaysFor('SN', 2026).find((h) => h.name === 'Buß- und Bettag')?.date).toBe('2026-11-18');
  });
});

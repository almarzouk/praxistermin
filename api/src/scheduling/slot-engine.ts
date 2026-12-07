import { DateTime, Interval } from 'luxon';

export const PRACTICE_TZ = 'Europe/Berlin';

export interface WorkingWindow {
  weekday: number; // ISO 1..7
  startTime: string; // HH:MM
  endTime: string;
  locationId: string;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface Period {
  start: Date;
  end: Date;
}

export interface PractitionerInput {
  id: string;
  windows: WorkingWindow[];
  absences: Period[];
}

export interface SlotQuery {
  fromDate: string; // yyyy-MM-dd, practice-local
  toDate: string; // inclusive
  durationMinutes: number;
  bufferMinutes: number;
  stepMinutes: number;
  practitioners: PractitionerInput[];
  holidays: Set<string>;
  /** Occupied periods per resource id (practitioners, rooms, devices). */
  busy: Map<string, Period[]>;
  /** If the appointment type needs a room / device, the candidate ids. Empty array = none available. */
  roomIds?: string[] | null;
  deviceIds?: string[] | null;
  /** Location of each room/device; a slot only uses rooms and devices at the window's location. */
  resourceLocation?: Map<string, string>;
  now: Date;
  minLeadMinutes: number;
  maxDaysAhead: number;
  /** Remaining quota per date (yyyy-MM-dd). Missing key = unlimited. */
  quotaLeft?: Map<string, number>;
  limit?: number;
}

export interface Slot {
  start: string; // ISO with offset
  end: string;
  practitionerId: string;
  locationId: string;
  roomId: string | null;
  deviceId: string | null;
}

const overlaps = (aStart: number, aEnd: number, b: Period) => aStart < b.end.getTime() && b.start.getTime() < aEnd;

export function isFree(busy: Period[] | undefined, start: number, end: number): boolean {
  return !busy || !busy.some((p) => overlaps(start, end, p));
}

function pickFree(
  ids: string[] | null | undefined,
  busy: Map<string, Period[]>,
  start: number,
  end: number,
  locationId: string,
  where?: Map<string, string>,
): string | null | false {
  if (ids === undefined || ids === null) return null; // not required
  for (const id of ids) if ((!where || where.get(id) === locationId) && isFree(busy.get(id), start, end)) return id;
  return false; // required but none free
}

/** Local wall-clock time on a date in the practice time zone; DST-safe via luxon. */
export function localDateTime(date: string, hhmm: string, zone = PRACTICE_TZ): DateTime {
  return DateTime.fromISO(`${date}T${hhmm}`, { zone });
}

/**
 * Computes bookable slots. Pure function: all data is passed in, so it is easy to unit test
 * (working hours, absences, holidays, buffers, lead time, quotas and the DST switch).
 */
export function computeSlots(q: SlotQuery): Slot[] {
  const out: Slot[] = [];
  const earliest = q.now.getTime() + q.minLeadMinutes * 60_000;
  const lastDay = DateTime.fromJSDate(q.now, { zone: PRACTICE_TZ }).startOf('day').plus({ days: q.maxDaysAhead });
  let day = DateTime.fromISO(q.fromDate, { zone: PRACTICE_TZ }).startOf('day');
  const to = DateTime.fromISO(q.toDate, { zone: PRACTICE_TZ }).startOf('day');
  const durMs = q.durationMinutes * 60_000;
  const bufMs = q.bufferMinutes * 60_000;

  while (day <= to && day <= lastDay) {
    const date = day.toISODate()!;
    // A day with an exhausted quota offers nothing; otherwise every free slot is a valid choice.
    const left = q.quotaLeft?.has(date) ? q.quotaLeft.get(date)! : Infinity;
    if (!q.holidays.has(date) && left > 0) {
      const candidates: Slot[] = [];
      for (const p of q.practitioners) {
        for (const w of p.windows) {
          if (w.weekday !== day.weekday) continue;
          if (w.validFrom && date < w.validFrom) continue;
          if (w.validTo && date > w.validTo) continue;
          const winEnd = localDateTime(date, w.endTime).toMillis();
          for (let t = localDateTime(date, w.startTime); t.toMillis() + durMs <= winEnd; t = t.plus({ minutes: q.stepMinutes })) {
            const s = t.toMillis();
            const e = s + durMs;
            if (s < earliest) continue;
            if (p.absences.some((a) => overlaps(s, e, a))) continue;
            if (!isFree(q.busy.get(p.id), s - bufMs, e + bufMs)) continue;
            const roomId = pickFree(q.roomIds, q.busy, s, e, w.locationId, q.resourceLocation);
            if (roomId === false) continue;
            const deviceId = pickFree(q.deviceIds, q.busy, s, e, w.locationId, q.resourceLocation);
            if (deviceId === false) continue;
            candidates.push({
              start: DateTime.fromMillis(s, { zone: PRACTICE_TZ }).toISO()!,
              end: DateTime.fromMillis(e, { zone: PRACTICE_TZ }).toISO()!,
              practitionerId: p.id,
              locationId: w.locationId,
              roomId,
              deviceId,
            });
          }
        }
      }
      candidates.sort((a, b) => a.start.localeCompare(b.start));
      for (const c of candidates) {
        out.push(c);
        if (q.limit && out.length >= q.limit) return out;
      }
    }
    day = day.plus({ days: 1 });
  }
  return out;
}

/** Checks one requested slot against the same rules; used when booking so the client cannot skip rules. */
export function slotIsOffered(q: SlotQuery, start: string, practitionerId: string): Slot | undefined {
  const date = DateTime.fromISO(start, { zone: PRACTICE_TZ }).toISODate()!;
  const startMs = DateTime.fromISO(start).toMillis();
  return computeSlots({ ...q, fromDate: date, toDate: date, limit: undefined }).find(
    (s) => s.practitionerId === practitionerId && DateTime.fromISO(s.start).toMillis() === startMs,
  );
}

export const toRange = (start: Date | string, end: Date | string) =>
  `[${new Date(start).toISOString()},${new Date(end).toISOString()})`;

export function berlinDate(d: Date | string = new Date()): string {
  return DateTime.fromJSDate(new Date(d), { zone: PRACTICE_TZ }).toISODate()!;
}

export function dayBounds(date: string): Period {
  const s = DateTime.fromISO(date, { zone: PRACTICE_TZ }).startOf('day');
  return { start: s.toJSDate(), end: s.plus({ days: 1 }).toJSDate() };
}

export { Interval };

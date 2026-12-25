import { DateTime } from 'luxon';
import { TZ } from '@/lib/format';
import type { AppointmentStatus } from '@/lib/types';

/** The picture always runs from 7 to 19 h, so days can be compared at a glance. All times are minutes of the day. */
export const DAY_FROM = 7 * 60;
export const DAY_TO = 19 * 60;
/** Same limits as the live waiting room: calm, a while, too long. */
export const WAIT_MID = 15;
export const WAIT_LONG = 30;

export type Phase = 'expected' | 'waiting' | 'room' | 'done' | 'missed';
export type Source = 'online' | 'phone' | 'walk_in' | 'recall' | 'waitlist';

export interface Visit {
  id: string;
  lane: string;
  start: number;
  end: number;
  /** Real waiting room times; null while nothing has happened yet. */
  arrived: number | null;
  called: number | null;
  finished: number | null;
  label: string;
  type: string;
  typeId: string;
  color: string;
  source: Source;
  status: AppointmentStatus;
  number: number | null;
  room: string | null;
  href?: string;
}

export interface Lane {
  key: string;
  name: string;
  color?: string;
  /** Opening hours as [from, to] in minutes. */
  hours: [number, number][];
  /** Shown instead of appointments: holiday, illness, no consultation today. */
  note?: string;
}

export interface ApiDay {
  date: string;
  holiday: string | null;
  previous: string | null;
  next: string | null;
  appointments: {
    id: string; startsAt: string; endsAt: string; status: AppointmentStatus; source: Source; practitionerId: string; locationId: string;
    typeId: string; typeName: string; typeColor: string; patientName: string; callNumber: number | null; queueStatus: string | null;
    arrivedAt: string | null; calledAt: string | null; startedAt: string | null; finishedAt: string | null; roomName: string | null;
  }[];
  hours: { practitionerId: string; startTime: string; endTime: string }[];
  absences: { practitionerId: string; startsAt: string; endsAt: string; reason: string }[];
}

export const clock = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const hhmm = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
export const level = (wait: number): 'short' | 'mid' | 'long' => (wait >= WAIT_LONG ? 'long' : wait >= WAIT_MID ? 'mid' : 'short');

/** Minutes of the day in Berlin for ISO instants of one date; safe on days when the clocks change. */
export function minuteReader(date: string) {
  const seven = DateTime.fromISO(`${date}T07:00`, { zone: TZ }).toMillis();
  return (iso: string) => DAY_FROM + (Date.parse(iso) - seven) / 60_000;
}

export function visitsOf(day: ApiDay): Visit[] {
  const at = minuteReader(day.date);
  const opt = (iso: string | null) => (iso ? at(iso) : null);
  return day.appointments.map((a) => ({
    id: a.id, lane: a.practitionerId, start: at(a.startsAt), end: at(a.endsAt), arrived: opt(a.arrivedAt), called: opt(a.calledAt ?? a.startedAt), finished: opt(a.finishedAt),
    label: a.patientName, type: a.typeName, typeId: a.typeId, color: a.typeColor, source: a.source, status: a.status, number: a.callNumber, room: a.roomName, href: `/app/termine/${a.id}`,
  }));
}

/**
 * Where is this person at minute t? Up to `known` the recorded times decide, after that the plan does.
 * `known` is the current minute today, the end of the day for the past and 0 for the future.
 */
export function phaseAt(v: Visit, t: number, known: number): Phase {
  if (v.status === 'no_show') return t >= v.start ? 'missed' : 'expected';
  if (t > known) return t >= v.end ? 'done' : t >= v.start ? 'room' : 'expected';
  if (v.arrived !== null) {
    if (t < v.arrived) return 'expected';
    if (v.called === null || t < v.called) return 'waiting';
    return v.finished === null || t < v.finished ? 'room' : 'done';
  }
  if (v.status === 'done') return t >= v.end ? 'done' : t >= v.start ? 'room' : 'expected';
  return 'expected';
}

export const waitAt = (v: Visit, t: number) => (v.arrived === null ? 0 : Math.max(0, Math.round(Math.min(t, v.called ?? t) - v.arrived)));

/** Everybody keeps the seat taken on arrival until being called, like in a real waiting room. */
export function seatPlan(visits: Visit[]): Map<string, number> {
  const seats: number[] = [];
  const out = new Map<string, number>();
  for (const v of [...visits].filter((x) => x.arrived !== null).sort((a, b) => a.arrived! - b.arrived!)) {
    let seat = seats.findIndex((until) => until <= v.arrived!);
    if (seat < 0) seat = seats.length;
    seats[seat] = v.called ?? Infinity;
    out.set(v.id, seat);
  }
  return out;
}

export interface Moment {
  at: number;
  /** Minutes waited so far, one entry per waiting person, longest first. */
  waits: number[];
}

/** Who was waiting when: one column every `step` minutes up to `known`. */
export function crowd(visits: Visit[], known: number, step = 5): Moment[] {
  const out: Moment[] = [];
  for (let at = DAY_FROM; at < DAY_TO; at += step) {
    const waits = at > known ? [] : visits.filter((v) => phaseAt(v, at, known) === 'waiting').map((v) => waitAt(v, at));
    out.push({ at, waits: waits.sort((a, b) => b - a) });
  }
  return out;
}

/** The minute with the fullest waiting room; a good place to look back at a finished day. */
export function busiest(moments: Moment[]): number | null {
  let best: Moment | null = null;
  for (const m of moments) if (m.waits.length > (best?.waits.length ?? 0)) best = m;
  return best ? best.at : null;
}

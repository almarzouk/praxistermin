import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import { addDays, today, TZ } from '@/lib/format';
import type { AppointmentStatus } from '@/lib/types';
import type { ApiDay } from '../day/model';

export const REFRESH = 60_000;

export interface Dashboard {
  today: { total: number; confirmed?: number; cancelled?: number };
  pendingConfirmations: number;
  waitlist: number;
  onlineBookingsLast7Days: number;
  next: { id: string; startsAt: string; status: AppointmentStatus; patientName: string; typeName: string; practitionerName: string }[];
}

interface Counts { appointments: number; waitMinutes: number; waited: number }
export interface SeriesDay extends Counts { date: string; practitionerId: string; done: number; noShows: number; cancelled: number; online: number; phone: number; walkIn: number; recall: number; waitlist: number }
export interface Series {
  range: { from: string; to: string };
  days: SeriesDay[];
  types: { typeId: string; name: string; color: string; practitionerId: string; appointments: number; noShows: number }[];
  hours: (Counts & { weekday: number; hour: number; practitionerId: string })[];
}

export const useDashboard = () => useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/dashboard'), refetchInterval: REFRESH });
export const useDay = (date: string | null) =>
  useQuery({ queryKey: ['dashboard-day', date], queryFn: () => api<ApiDay>('/dashboard/day', { query: { date } }), enabled: !!date, refetchInterval: REFRESH, placeholderData: keepPreviousData });

/** The chosen period; the one before it (for the comparison) comes from the 90 days that are loaded anyway. */
export function useSeries(days: number) {
  const to = today();
  const from = addDays(to, -(days - 1));
  const all = useQuery({ queryKey: ['dashboard-series', to], queryFn: () => api<Series>('/dashboard/series', { query: { from: addDays(to, -89), to } }), refetchInterval: 5 * REFRESH });
  const ranged = useQuery({ queryKey: ['dashboard-series', from, to], queryFn: () => api<Series>('/dashboard/series', { query: { from, to } }), enabled: days < 90, placeholderData: keepPreviousData, refetchInterval: 5 * REFRESH });
  return { all, current: days < 90 ? ranged : all, from, to, before: days <= 30 ? { from: addDays(from, -days), to: addDays(from, -1) } : null };
}

export type Sum = Omit<SeriesDay, 'date' | 'practitionerId'>;
const EMPTY: Sum = { appointments: 0, done: 0, noShows: 0, cancelled: 0, online: 0, phone: 0, walkIn: 0, recall: 0, waitlist: 0, waitMinutes: 0, waited: 0 };
export function add(rows: Partial<Sum>[]): Sum {
  const out = { ...EMPTY };
  for (const row of rows) for (const key of Object.keys(EMPTY) as (keyof Sum)[]) out[key] += row[key] ?? 0;
  return out;
}
export const avgWait = (s: Pick<Sum, 'waitMinutes' | 'waited'>) => (s.waited ? s.waitMinutes / s.waited : null);
/** Share of finished appointments nobody came to. */
export const missedShare = (s: Pick<Sum, 'done' | 'noShows'>) => (s.done + s.noShows ? s.noShows / (s.done + s.noShows) : 0);

export interface Bucket { key: string; from: string; to: string; sum: Sum }
/** One bucket per practice day, or per week when the period is long. Closed days are left out. */
export function buckets(rows: SeriesDay[], weekly: boolean): Bucket[] {
  const map = new Map<string, SeriesDay[]>();
  for (const r of rows) {
    const key = weekly ? DateTime.fromISO(r.date, { zone: TZ }).startOf('week').toISODate()! : r.date;
    map.set(key, [...(map.get(key) ?? []), r]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => ({ key, from: list[0].date, to: list[list.length - 1].date, sum: add(list) }));
}

/**
 * Live updates from the waiting room. The stream opens a moment after the page is ready, because it stays open;
 * the regular refresh works without it.
 */
export function useQueueEvents(active: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!active) return;
    let source: EventSource | null = null;
    const start = window.setTimeout(() => {
      source = new EventSource('/api/v1/queue/stream');
      source.addEventListener('queue', () => {
        for (const key of ['dashboard-day', 'dashboard', 'queue']) void qc.invalidateQueries({ queryKey: [key] });
      });
    }, 4000);
    return () => {
      window.clearTimeout(start);
      source?.close();
    };
  }, [active, qc]);
}

export const useScope = <T extends { practitionerId: string }>(rows: T[] | undefined, doctors: Set<string> | null) =>
  useMemo(() => (rows ?? []).filter((r) => !doctors || doctors.has(r.practitionerId)), [rows, doctors]);

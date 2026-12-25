'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { api } from '@/lib/api';
import { addDays, fmt, minutesOfDay, startOfWeek, today } from '@/lib/format';
import { drShort } from '@/lib/hooks';
import type { AppointmentStatus, CalendarAppointment, Practitioner } from '@/lib/types';
import { DAY_FROM, DAY_TO, hhmm } from './day/model';

const place = (l: number, w = 0) => ({ '--l': l, '--w': w }) as CSSProperties;
const ofDay = (m: number) => (Math.min(DAY_TO, Math.max(DAY_FROM, m)) - DAY_FROM) / (DAY_TO - DAY_FROM);
const DAY = 86_400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/**
 * One appointment on the track of its day from 7 to 19 h. Everything it shows is also written next to it,
 * so it is hidden from screen readers; the other capsules are a shortcut for the mouse.
 */
export function DayStrip({ startsAt, endsAt, others = [], hours = [] }: { startsAt: string; endsAt: string; others?: { id: string; startsAt: string; endsAt: string; label: string }[]; hours?: [number, number][] }) {
  const start = ofDay(minutesOfDay(startsAt));
  return (
    <div className="strip" aria-hidden>
      <div className="strip-axis">
        {Array.from({ length: 13 }, (_, i) => <span key={i} style={place(i / 12)} data-minor={i % 2 ? '' : undefined} data-end={i === 12 ? '' : undefined}>{7 + i}</span>)}
      </div>
      <div className="strip-track">
        {hours.map(([a, b]) => <span key={a} className="strip-open" style={place(ofDay(a), ofDay(b) - ofDay(a))} />)}
        {others.map((o) => {
          const l = ofDay(minutesOfDay(o.startsAt));
          return <Link key={o.id} href={`/app/termine/${o.id}`} tabIndex={-1} title={o.label} className="strip-pill" style={place(l, ofDay(minutesOfDay(o.endsAt)) - l)} />;
        })}
        <span className="strip-own" style={place(start, ofDay(minutesOfDay(endsAt)) - start)} />
      </div>
    </div>
  );
}

/** The same strip for staff, with the rest of the doctor's day around the appointment. */
export function DoctorDayStrip({ id, startsAt, endsAt, practitionerId }: { id: string; startsAt: string; endsAt: string; practitionerId: string }) {
  const date = fmt.isoDate(startsAt);
  const weekday = ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const day = useQuery({ queryKey: ['calendar', 'strip', date, practitionerId], queryFn: () => api<{ appointments: CalendarAppointment[] }>('/calendar', { query: { from: date, to: date, practitionerId } }) });
  const doctor = useQuery({ queryKey: ['practitioner', practitionerId], queryFn: () => api<{ workingHours: { weekday: number; startTime: string; endTime: string }[] }>(`/practitioners/${practitionerId}`), staleTime: 300_000 });
  return (
    <DayStrip
      startsAt={startsAt}
      endsAt={endsAt}
      hours={(doctor.data?.workingHours ?? []).filter((h) => h.weekday === weekday).map((h) => [hhmm(h.startTime), hhmm(h.endTime)])}
      others={(day.data?.appointments ?? []).filter((a) => a.id !== id).map((a) => ({ id: a.id, startsAt: a.startsAt, endsAt: a.endsAt, label: `${fmt.time(a.startsAt)} ${a.patientName}, ${a.typeName}` }))}
    />
  );
}

/** All visits of one person: ten months back, two ahead. */
export function VisitStrip({ visits }: { visits: { id: string; startsAt: string; status: AppointmentStatus; typeName: string }[] }) {
  const locale = useLocale();
  const now = today();
  const first = `${addDays(now, -300).slice(0, 8)}01`;
  const span = days(first, addDays(now, 62));
  const at = (iso: string) => days(first, iso) / span;
  const months = Array.from({ length: 13 }, (_, i) => { const d = new Date(`${first}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + i); return d.toISOString().slice(0, 10); }).filter((m) => at(m) < 0.97);
  const shown = visits.filter((v) => { const p = at(fmt.isoDate(v.startsAt)); return p >= 0 && p <= 1; });
  if (!shown.length) return null;
  const month = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'de-DE', { month: 'short', timeZone: 'UTC' });
  return (
    <div className="strip" aria-hidden>
      <div className="strip-axis">{months.map((m, i) => <span key={m} style={place(at(m))} data-minor={i % 3 ? '' : undefined}>{month.format(new Date(m))}</span>)}</div>
      <div className="strip-track">
        {shown.map((v) => <Link key={v.id} href={`/app/termine/${v.id}`} tabIndex={-1} title={`${fmt.date(v.startsAt, locale)} ${v.typeName}`} data-status={v.status} className="strip-dot" style={place(0.012 + at(fmt.isoDate(v.startsAt)) * 0.976)} />)}
        <span className="strip-now" style={place(0.012 + at(now) * 0.976)} />
      </div>
    </div>
  );
}

/** From when to when somebody could come, on a scale shared by the whole list. */
export function PeriodStrip({ from, to, first, last, quiet }: { from: string; to: string; first: string; last: string; quiet?: boolean }) {
  const span = Math.max(1, days(first, last) + 1);
  const l = Math.max(0, days(first, from)) / span;
  return <span className="period" data-quiet={quiet ? '' : undefined} aria-hidden><i style={place(l, Math.min(1, (days(first, to) + 1) / span) - l)} /></span>;
}

const REASON = { urlaub: '#3a6fd8', krank: 'var(--color-coral)', fortbildung: '#8a4fc7', sonstiges: 'var(--color-slate-300)' } as const;
export interface AwayItem { id: string; practitionerId: string; startsAt: string; endsAt: string; reason: keyof typeof REASON }

/** Who is away when: one track per doctor over a quarter, starting three weeks back. */
export function AbsenceTracks({ items, doctors }: { items: AwayItem[]; doctors: Practitioner[] }) {
  const t = useTranslations('absences');
  const locale = useLocale();
  const first = startOfWeek(addDays(today(), -21));
  const span = 13 * 7;
  const at = (iso: string) => Math.min(1, Math.max(0, days(first, iso) / span));
  const weeks = Array.from({ length: 13 }, (_, i) => addDays(first, i * 7));
  return (
    <div className="away" role="group" aria-label={t('tracks')}>
      <div className="away-lane" aria-hidden><span /><div className="strip-axis">{weeks.map((w, i) => <span key={w} style={place(at(w))} data-minor={i % 3 ? '' : undefined}>{fmt.dayMonth(w)}</span>)}</div></div>
      {doctors.map((d) => {
        const own = items.filter((a) => a.practitionerId === d.id).map((a) => ({ ...a, l: at(fmt.isoDate(a.startsAt)), r: at(fmt.isoDate(a.endsAt)) })).filter((a) => a.r > 0 && a.l < 1).sort((a, b) => a.l - b.l);
        return (
          <div key={d.id} className="away-lane">
            <b><i style={{ background: d.color }} aria-hidden />{drShort(d)}</b>
            <div className="strip-track strip">
              {weeks.slice(1).map((w) => <i key={w} className="away-week" style={place(at(w))} aria-hidden />)}
              {own.map((a, i) => {
                const lastDay = fmt.isoDate(new Date(Date.parse(a.endsAt) - 1));
                const firstDay = fmt.isoDate(a.startsAt);
                const text = `${t(`r.${a.reason}`)}, ${firstDay === lastDay ? fmt.dayMonth(firstDay) : t('fromTo', { from: fmt.dayMonth(firstDay), to: fmt.dayMonth(lastDay) })}`;
                const right = (own[i + 1]?.l ?? 1) - a.r;
                const left = a.l - (own[i - 1]?.r ?? 0);
                return (
                  <span key={a.id}>
                    <Link href={`/app/kalender?ansicht=week&arzt=${d.id}&tag=${firstDay}`} className="away-bar" style={{ ...place(a.l, a.r - a.l), '--c': REASON[a.reason] } as CSSProperties} aria-label={`${drShort(d)}: ${text}`} title={fmt.dateLong(firstDay, locale)} />
                    {right > 0.2 ? <span className="away-text max-sm:hidden" style={{ left: `${a.r * 100}%` }} aria-hidden>{text}</span> : left > 0.2 && <span className="away-text max-sm:hidden" style={{ right: `${(1 - a.l) * 100}%` }} aria-hidden>{text}</span>}
                  </span>
                );
              })}
              <span className="strip-now" style={place(at(today()))} aria-hidden />
            </div>
          </div>
        );
      })}
    </div>
  );
}

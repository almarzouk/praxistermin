'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useImperativeHandle, useState, type Ref } from 'react';
import { api } from '@/lib/api';
import { addDays, fmt, minutesOfDay, startOfWeek, today } from '@/lib/format';
import { drShort } from '@/lib/hooks';
import type { CalendarAppointment, Practitioner } from '@/lib/types';
import { busiest, clock, crowd, hhmm, minuteReader, phaseAt, visitsOf, waitAt, type Lane, type Phase, type Source, type Visit } from '../day/model';
import { PracticeDay, SOURCE_COLOR, type ColourBy } from '../day/practice-day';
import { useScrub } from '../day/use-scrub';
import { WaitingRoom } from '../day/waiting-room';
import { cx, ErrorState } from '../ui';
import { Choice, useNow } from '../viz';
import { REFRESH, useDay, useQueueEvents } from './data';

const PHASES: Phase[] = ['expected', 'waiting', 'room', 'done', 'missed'];
export const PHASE_COLOR: Record<Phase, string> = { expected: '#a9e4da', waiting: '#ffb52e', room: '#0f9b8e', done: '#0c5a62', missed: '#ff7a66' };

export interface PictureHandle {
  /** Shows a day, and a minute of it, for example after a click in a chart. */
  show: (date: string, minute?: number) => void;
}

interface Props {
  ref?: Ref<PictureHandle>;
  doctors: Practitioner[];
  /** Doctors see their own week, one lane per day; everybody else sees one lane per doctor. */
  week?: Practitioner;
  tag: string;
  onTag: (date: string) => void;
  colour: ColourBy;
  pick: string;
  onView: (colour: ColourBy, pick: string) => void;
}

interface WeekCalendar { appointments: (CalendarAppointment & { typeId: string })[]; absences: { startsAt: string; endsAt: string; reason: string }[] }

export function DayPicture({ ref, doctors, week, tag, onTag, colour, pick, onView }: Props) {
  const t = useTranslations('day');
  const ta = useTranslations('calendar.absence');
  const locale = useLocale();
  const now = useNow(15_000);
  const box = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const todayIso = today();
  const nowMinute = now === null ? null : minutesOfDay(new Date(now).toISOString());

  // Closed today, or the middle of the night: look back at the last practice day.
  const present = useDay(todayIso);
  const closed = !!present.data && present.data.date === todayIso && present.data.appointments.length === 0;
  const night = nowMinute !== null && nowMinute < 5 * 60;
  const date = tag || ((closed || night) && present.data?.previous) || todayIso;
  const chosen = useDay(date);
  const day = chosen.data;
  const shown = day?.date ?? date;

  const weekStart = startOfWeek(shown);
  const calendar = useQuery({ queryKey: ['calendar', 'week', weekStart], queryFn: () => api<WeekCalendar>('/calendar', { query: { from: weekStart, to: addDays(weekStart, 5) } }), enabled: !!week && !!day, refetchInterval: REFRESH });
  const hours = useQuery({ queryKey: ['practitioner', week?.id], queryFn: () => api<{ workingHours: { weekday: number; startTime: string; endTime: string }[] }>(`/practitioners/${week!.id}`), enabled: !!week, staleTime: REFRESH * 5 });

  const known = shown < todayIso ? 1440 : shown > todayIso ? 0 : (nowMinute ?? 0);
  const keys = useMemo(() => new Set(doctors.map((d) => d.id)), [doctors]);
  /** Everyone on the chosen day. */
  const people = useMemo(() => (day ? visitsOf(day).filter((v) => keys.has(v.lane)) : []), [day, keys]);
  const moments = useMemo(() => crowd(people, known), [people, known]);

  const lanes = useMemo<Lane[]>(() => {
    if (!day) return [];
    if (week) {
      return Array.from({ length: 6 }, (_, i) => addDays(weekStart, i)).flatMap((iso, i) => {
        const open = (hours.data?.workingHours ?? []).filter((h) => h.weekday === i + 1).map((h) => [hhmm(h.startTime), hhmm(h.endTime)] as [number, number]);
        const away = calendar.data?.absences.find((a) => fmt.isoDate(a.startsAt) <= iso && fmt.isoDate(new Date(Date.parse(a.endsAt) - 1)) >= iso);
        const any = calendar.data?.appointments.some((a) => fmt.isoDate(a.startsAt) === iso);
        if (i === 5 && !open.length && !any) return [];
        return [{ key: iso, name: fmt.weekday(iso, locale), hours: away || !any ? [] : open, note: away ? ta(away.reason as 'urlaub') : any === false ? t('noConsultation') : undefined }];
      });
    }
    return doctors.map((d) => {
      const away = day.absences.find((a) => a.practitionerId === d.id);
      const has = people.some((v) => v.lane === d.id);
      const open = day.hours.filter((h) => h.practitionerId === d.id).map((h) => [hhmm(h.startTime), hhmm(h.endTime)] as [number, number]);
      return { key: d.id, name: drShort(d), color: d.color, hours: has ? open : [], note: has ? undefined : away ? ta(away.reason as 'urlaub') : day.holiday ? day.holiday : open.length ? t('noAppointments') : t('noConsultation') };
    });
  }, [day, week, weekStart, hours.data, calendar.data, doctors, people, locale, t, ta]);

  const visits = useMemo<Visit[]>(() => {
    if (!week) return people;
    const others = (calendar.data?.appointments ?? []).filter((a) => fmt.isoDate(a.startsAt) !== shown).map((a): Visit => {
      const iso = fmt.isoDate(a.startsAt);
      const at = minuteReader(iso);
      return { id: a.id, lane: iso, start: at(a.startsAt), end: at(a.endsAt), arrived: null, called: null, finished: null, label: a.patientName, type: a.typeName, typeId: a.typeId, color: a.typeColor, source: a.source as Source, status: a.status, number: null, room: null, href: `/app/termine/${a.id}` };
    });
    return [...others, ...people.map((v) => ({ ...v, lane: shown }))];
  }, [week, people, calendar.data, shown]);

  const lastEnd = Math.max(0, ...people.map((v) => v.end));
  const live = shown === todayIso && nowMinute !== null && nowMinute <= lastEnd + 15;
  const fullest = busiest(moments);
  const home = live ? nowMinute : known > 0 && fullest !== null ? fullest : (people[0]?.start ?? 0);
  const scrub = useScrub(home);
  const minute = Math.floor(scrub.t);
  const { set: setTime, reset } = scrub;
  useQueueEvents(shown === todayIso);

  const show = useCallback((iso: string, at?: number) => {
    onTag(iso === todayIso ? '' : iso);
    if (at === undefined) reset();
    else setTime(at);
    box.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [onTag, reset, setTime, todayIso]);
  useImperativeHandle(ref, () => ({ show }), [show]);
  const go = (iso: string) => {
    onTag(iso === todayIso ? '' : iso);
    reset();
  };

  if (chosen.isError && !day) return <ErrorState error={chosen.error} retry={() => chosen.refetch()} />;

  const phases = new Map<Phase, number>();
  for (const v of people) {
    const p = phaseAt(v, minute, known);
    phases.set(p, (phases.get(p) ?? 0) + 1);
  }
  const chips =
    colour === 'phase'
      ? PHASES.map((p) => ({ key: p as string, label: t(`phase.${p}`), color: PHASE_COLOR[p], n: phases.get(p) ?? 0 }))
      : colour === 'type'
        ? [...new Map(visits.map((v) => [v.typeId, v])).values()].map((v) => ({ key: v.typeId, label: v.type, color: v.color, n: visits.filter((x) => x.typeId === v.typeId).length })).sort((a, b) => b.n - a.n)
        : (['online', 'phone', 'walk_in', 'recall', 'waitlist'] as const).map((s) => ({ key: s as string, label: t(`source.${s}`), color: SOURCE_COLOR[s], n: visits.filter((x) => x.source === s).length })).filter((c) => c.n > 0);
  const picked = chips.some((c) => c.key === pick) ? pick : '';
  const match = picked ? (v: Visit) => (colour === 'phase' ? phaseAt(v, v.lane === shown || !week ? minute : v.lane < shown ? 1440 : 0, week && v.lane !== shown ? (v.lane < todayIso ? 1440 : 0) : known) === picked : colour === 'type' ? v.typeId === picked : v.source === picked) : undefined;

  const laneText = (lane: Lane) => {
    if (week) {
      const n = visits.filter((v) => v.lane === lane.key).length;
      return n ? t('nAppointments', { n }) : '';
    }
    const list = people.filter((v) => v.lane === lane.key);
    if (!list.length) return '';
    const inRoom = list.find((v) => phaseAt(v, minute, known) === 'room');
    const waiting = list.filter((v) => phaseAt(v, minute, known) === 'waiting').length;
    if (inRoom) return t('treats', { name: inRoom.label.split(',')[0], n: waiting });
    if (waiting) return t('nWaiting', { n: waiting });
    const next = list.find((v) => v.start > minute && v.status !== 'no_show');
    return next ? t('freeUntil', { time: clock(next.start) }) : t('finished');
  };

  const waitingNow = people.filter((v) => phaseAt(v, minute, known) === 'waiting');
  const note = tag
    ? shown > todayIso ? t('planNote', { n: people.length }) : known >= 1440 && fullest !== null && !scrub.away ? t('lookBack', { time: clock(fullest), n: waitingNow.length }) : ''
    : closed ? t('closedToday', { reason: present.data?.holiday ?? t('weekend') })
      : night ? t('beforeOpening')
        : live ? '' : shown === todayIso && fullest !== null && !scrub.away ? t('dayOver', { time: clock(fullest) }) : '';

  return (
    <div ref={box} className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-5">
        <div className="flex items-center gap-2">
          <button type="button" className="grid size-11 place-items-center rounded-full bg-white transition-colors hover:bg-brand-100 disabled:opacity-50" disabled={!day?.previous} onClick={() => day?.previous && go(day.previous)} aria-label={t('previousDay')}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" className="grid size-11 place-items-center rounded-full bg-white transition-colors hover:bg-brand-100 disabled:opacity-50" disabled={!day?.next} onClick={() => day?.next && go(day.next)} aria-label={t('nextDay')}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
        <h2 className="text-xl font-bold tracking-[-0.03em] sm:text-2xl" aria-live="polite"><span className="max-sm:hidden">{fmt.dayName(shown, locale)}</span><span className="sm:hidden">{fmt.dateShort(shown, locale)}</span></h2>
        {note && <p className="order-last basis-full text-[0.9375rem] text-muted sm:order-none sm:basis-auto">{note}</p>}
        <div className="ml-auto flex items-center gap-2">
          {(tag || (scrub.away && !scrub.playing)) && (
            <button type="button" onClick={() => (tag ? go(todayIso) : reset())} className="h-11 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors hover:bg-white">{tag ? t('toToday') : live ? t('toNow') : t('reset')}</button>
          )}
          <button type="button" onClick={scrub.away || !live ? scrub.toggle : () => scrub.play(420)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[0.9375rem] font-semibold transition-colors hover:bg-brand-100 sm:pr-5">
            {scrub.playing ? <Pause className="size-4.5 fill-current" aria-hidden /> : <Play className="size-4.5 fill-current" aria-hidden />}
            <span className="max-sm:sr-only">{scrub.playing ? t('pause') : t('play')}</span>
          </button>
        </div>
      </div>

      <div className={cx('transition-opacity', chosen.isPlaceholderData && 'opacity-60')}>
        {day ? (
          <PracticeDay
            label={t('pictureLabel', { date: fmt.dayName(shown, locale) })}
            lanes={lanes}
            visits={visits}
            known={known}
            t={scrub.t}
            onTime={setTime}
            colour={colour}
            match={match}
            laneText={laneText}
            laneTime={week ? (key) => (key === shown ? 'hand' : key < shown ? 'past' : 'future') : undefined}
            onLane={week ? go : undefined}
            activeLane={week ? shown : undefined}
            live={live && !scrub.away}
            spot={spot}
            moments={moments}
            crowdText={<><b>{t('waitingRoom')}</b><span>{t('dotNote')}</span></>}
            spoken={t('spoken', { time: clock(minute), n: waitingNow.length })}
          />
        ) : (
          <div className="grid gap-2.5 py-14" role="status"><span className="sr-only">{t('loading')}</span>{[0, 1, 2, 3].map((i) => <span key={i} className="breathe h-15 rounded-full bg-white/70 md:ml-53" style={{ animationDelay: `${i * 150}ms` }} />)}</div>
        )}
      </div>

      <div className="mt-6 mb-6"><WaitingRoom visits={people} t={scrub.t} known={known} names seats={week ? 12 : 14} onPoint={setSpot} /></div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Choice label={t('colourBy')} value={colour} onChange={(c) => onView(c, '')} options={(['phase', 'type', 'source'] as const).map((c) => ({ value: c, label: t(`colour.${c}`) }))} />
        <ul className="flex flex-wrap gap-1.5" aria-label={t('legend')}>
          {chips.map((c) => (
            <li key={c.key}>
              <button type="button" aria-pressed={picked === c.key} onClick={() => onView(colour, picked === c.key ? '' : c.key)} className={cx('inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors', picked === c.key ? 'bg-ink text-white' : 'hover:bg-white')}>
                <i className={cx('h-4.5 w-2 rounded-full', c.key === 'missed' && 'bg-white')} style={c.key === 'missed' ? { boxShadow: `inset 0 0 0 2px ${c.color}` } : { background: c.color }} aria-hidden />
                {c.label}
                <span className="tabular font-medium">{c.n}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {waitingNow.length > 0 && <p className="sr-only" aria-live="off">{t('longest', { n: Math.max(...waitingNow.map((v) => waitAt(v, minute))) })}</p>}
    </div>
  );
}

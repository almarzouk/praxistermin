'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { fmt, minutesOfDay, today } from '@/lib/format';
import { drShort, useLocations, usePractitioners } from '@/lib/hooks';
import { can } from '@/lib/session';
import type { Me } from '@/lib/types';
import { level, phaseAt, visitsOf, waitAt } from '../day/model';
import type { ColourBy } from '../day/practice-day';
import { cx, EmptyState, ErrorState, LinkButton, LoadingState } from '../ui';
import { Choice, countTicks, Heat, Live, Panel, RankBars, Split, Trend, useNow, useUrlState, type Series as Line } from '../viz';
import { add, avgWait, buckets, missedShare, useDashboard, useDay, useScope, useSeries, type Sum } from './data';
import { DayPicture, type PictureHandle } from './day-picture';
import { Figures, Funnel, PendingSheet, PerHundred, Vials, VisitList, type Cell } from './parts';

type Metric = 'appointments' | 'wait' | 'missed';
const METRICS = ['appointments', 'wait', 'missed'] as const;
const SOURCES = [
  { key: 'online', field: 'online', color: 'var(--viz-1)' },
  { key: 'phone', field: 'phone', color: 'var(--viz-3)' },
  { key: 'walk_in', field: 'walkIn', color: 'var(--viz-4)' },
  { key: 'recall', field: 'recall', color: 'var(--viz-5)' },
  { key: 'waitlist', field: 'waitlist', color: 'var(--viz-6)' },
] as const;

interface Campaign { id: string; name: string; status: string; targets: number; sent: number; booked: number }
interface WaitlistEntry { id: string; status: string; earliestDate: string; latestDate: string; patientId: string; patientName: string; typeName: string }
interface Effect { withReminder: { finished: number; noShows: number; rate: number }; withoutReminder: { finished: number; noShows: number; rate: number } }

export function StartPage({ me }: { me: Me }) {
  const t = useTranslations('start');
  const td = useTranslations('day');
  const locale = useLocale();
  const isDoctor = me.role === 'arzt';
  const picture = useRef<PictureHandle>(null);
  const trend = useRef<HTMLDivElement>(null);
  const now = useNow(30_000);

  const [range, setRange] = useUrlState<'7' | '30' | '90'>('zeitraum', '30', ['7', '30', '90']);
  const [doctor, setDoctor] = useUrlState<string>('arzt', '');
  const [place, setPlace] = useUrlState<string>('standort', '');
  const [tag, setTag] = useUrlState<string>('tag', '');
  const [colour, setColour] = useUrlState<ColourBy>('farbe', 'phase', ['phase', 'type', 'source']);
  const [pick, setPick] = useUrlState<string>('wahl', '');
  const [metric, setMetric] = useUrlState<Metric>('kennzahl', 'appointments', METRICS);
  const [heatBy, setHeatBy] = useUrlState<'load' | 'wait'>('stunden', 'load', ['load', 'wait']);
  const [pendingOpen, setPendingOpen] = useState(false);
  const setView = useCallback((c: ColourBy, p: string) => { setColour(c); setPick(p); }, [setColour, setPick]);

  const docs = usePractitioners();
  const places = useLocations();
  const board = useDashboard();
  const day = useDay(today());
  const series = useSeries(Number(range));

  const active = useMemo(() => (docs.data ?? []).filter((d) => d.isActive), [docs.data]);
  const shown = useMemo(
    () => active.filter((d) => (isDoctor ? d.id === me.practitionerId : (!place || d.locationId === place) && (!doctor || d.id === doctor))),
    [active, isDoctor, me.practitionerId, place, doctor],
  );
  const scope = useMemo(() => (shown.length === active.length || isDoctor ? null : new Set(shown.map((d) => d.id))), [shown, active, isDoctor]);

  const days = useScope(series.current.data?.days, scope);
  const allDays = useScope(series.all.data?.days, scope);
  const hours = useScope(series.current.data?.hours, scope);
  const types = useScope(series.current.data?.types, scope);

  const total = useMemo(() => add(days), [days]);
  const before = useMemo(() => (series.before ? add(allDays.filter((d) => d.date >= series.before!.from && d.date <= series.before!.to)) : null), [allDays, series.before]);
  const weekly = range === '90';
  const bins = useMemo(() => buckets(days, weekly), [days, weekly]);

  const people = useMemo(() => (day.data ? visitsOf(day.data).filter((v) => !scope || scope.has(v.lane)) : []), [day.data, scope]);
  const nowMinute = now === null ? 0 : minutesOfDay(new Date(now).toISOString());
  const waiting = people.filter((v) => phaseAt(v, nowMinute, nowMinute) === 'waiting').map((v) => waitAt(v, nowMinute));
  const longest = Math.max(0, ...waiting);
  const isToday = day.data?.date === today();
  const missedToday = people.filter((v) => v.status === 'no_show').length;
  const doneToday = people.filter((v) => v.status === 'done').length;

  const pct = (v: number) => fmt.percent(v, locale);
  const num = (v: number) => fmt.number(Math.round(v), locale);
  const min = (v: number) => t('min', { n: fmt.number(Math.round(v * 10) / 10, locale) });
  const change = (a: number | null, b: number | null | undefined, unit: 'min' | 'points') => {
    if (a === null || b === null || b === undefined || !before?.appointments) return undefined;
    const diff = Math.round((a - b) * (unit === 'min' ? 10 : 1000)) / 10;
    if (Math.abs(diff) < 0.1) return t('noChange');
    const text = fmt.number(Math.abs(diff), locale);
    return unit === 'min' ? t(diff > 0 ? 'longer' : 'shorter', { n: text }) : t(diff > 0 ? 'more' : 'fewer', { n: text });
  };
  const chooseMetric = (m: Metric) => {
    setMetric(m);
    trend.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const cells: Cell[] = [
    { key: 'today', label: t('today'), value: isToday ? people.length : null, format: num, note: t('todayNote', { done: doneToday, missed: missedToday }), href: isDoctor ? '/app/mein-tag' : '/app/kalender' },
    ...(isDoctor
      ? [{ key: 'waiting', label: t('waitingNow'), value: isToday ? waiting.length : null, format: num, note: longest ? t('longestNow', { n: longest }) : t('nobodyWaits'), tone: level(longest) === 'long' ? ('bad' as const) : undefined, href: '/app/mein-tag' }]
      : [
          { key: 'pending', label: t('pending'), value: board.data?.pendingConfirmations ?? null, format: num, note: t('pendingNote'), onClick: () => setPendingOpen(true) },
          { key: 'waitlist', label: t('waitlist'), value: board.data?.waitlist ?? null, format: num, note: t('waitlistNote'), href: '/app/warteliste' },
        ]),
    { key: 'wait', label: t('avgWait'), value: avgWait(total), format: min, note: change(avgWait(total), before && avgWait(before), 'min') ?? t('inRange', { n: range }), trend: bins.map((b) => avgWait(b.sum) ?? 0), onClick: () => chooseMetric('wait'), active: metric === 'wait' },
    { key: 'missed', label: t('missed'), value: missedShare(total), format: pct, note: change(missedShare(total), before && missedShare(before), 'points') ?? t('inRange', { n: range }), trend: bins.map((b) => missedShare(b.sum)), onClick: () => chooseMetric('missed'), active: metric === 'missed' },
  ];

  // ----- trend -----
  const x = bins.map((b) => (weekly ? t('weekShort', { date: fmt.dayMonth(b.key) }) : fmt.dayMonth(b.key)));
  const xLong = bins.map((b) => (weekly ? t('weekLong', { from: fmt.dayMonth(b.from), to: fmt.dayMonth(b.to) }) : fmt.dayName(b.key, locale)));
  const onlySource = colour === 'source' && pick ? pick : '';
  const sources = SOURCES.filter((s) => total[s.field] > 0);
  const lines: Line[] =
    metric === 'appointments'
      ? sources.filter((s) => !onlySource || s.key === onlySource).map((s) => ({ key: s.key, label: td(`source.${s.key}`), color: s.color, values: bins.map((b) => b.sum[s.field]) }))
      : [{ key: metric, label: t(`metric.${metric}`), color: metric === 'wait' ? 'var(--viz-1)' : 'var(--viz-2)', values: bins.map((b) => (metric === 'wait' ? avgWait(b.sum) : missedShare(b.sum))) }];
  const show = metric === 'appointments' ? num : metric === 'wait' ? min : pct;
  const headline: Record<Metric, string> = { appointments: num(total.appointments), wait: avgWait(total) === null ? '–' : min(avgWait(total)!), missed: pct(missedShare(total)) };

  // ----- hours -----
  const weekdays = useMemo(() => [...new Set(hours.map((h) => h.weekday))].sort(), [hours]);
  const columns = useMemo(() => [...new Set(hours.map((h) => h.hour))].sort((a, b) => a - b), [hours]);
  const perWeekday = useMemo(() => {
    const map = new Map<number, Set<string>>();
    for (const d of days) {
      const w = new Date(`${d.date}T12:00:00Z`).getUTCDay() || 7;
      map.set(w, (map.get(w) ?? new Set()).add(d.date));
    }
    return map;
  }, [days]);
  const grid = weekdays.map((w) =>
    columns.map((h) => {
      const sum = add(hours.filter((r) => r.weekday === w && r.hour === h) as Partial<Sum>[]);
      if (!sum.appointments) return null;
      return heatBy === 'load' ? sum.appointments / Math.max(1, perWeekday.get(w)?.size ?? 1) : (avgWait(sum) ?? null);
    }),
  );
  const jump = (w: string, h: string) => {
    const date = [...(perWeekday.get(Number(w)) ?? [])].filter((d) => d <= today()).sort().pop();
    if (date) picture.current?.show(date, Number(h) * 60 + 30);
  };

  // ----- types -----
  const byType = useMemo(() => {
    const map = new Map<string, { key: string; label: string; color: string; value: number }>();
    for (const r of types) {
      const e = map.get(r.typeId) ?? { key: r.typeId, label: r.name, color: r.color, value: 0 };
      e.value += r.appointments;
      map.set(r.typeId, e);
    }
    return [...map.values()].sort((a, b) => b.value - a.value);
  }, [types]);

  if (docs.isError) return <ErrorState error={docs.error} retry={() => docs.refetch()} />;
  const busy = series.current.isPlaceholderData;
  const loading = series.current.isPending;
  const refresh = () => { void day.refetch(); void board.refetch(); void series.current.refetch(); };

  return (
    <>
      <div className="mb-5 flex items-end justify-between gap-4 max-sm:items-start">
        <div className="min-w-0">
          <h1 className="text-[clamp(2.125rem,1.5rem+2.2vw,3.25rem)] leading-none font-bold tracking-[-0.045em]">{me.isDemo ? t('greetingPlain') : t('greeting', { name: me.firstName })}</h1>
          <p className="mt-2.5 text-[1.0625rem] leading-snug text-muted sm:text-lg">
            {!isToday || !people.length ? fmt.dateLong(new Date(), locale) : waiting.length ? t('stateWaiting', { n: waiting.length, min: longest }) : t('stateQuiet', { n: people.filter((v) => v.start > nowMinute).length })}
          </p>
        </div>
        {can.book(me.role) && <LinkButton href="/app/termine/neu" className="max-sm:size-11 max-sm:shrink-0 max-sm:px-0"><CalendarPlus className="size-4.5" aria-hidden /><span className="max-sm:sr-only">{t('newAppointment')}</span></LinkButton>}
      </div>

      <div className="mb-7 flex flex-wrap items-center gap-2 lg:mb-6">
        <Choice label={t('range')} value={range} onChange={setRange} options={(['7', '30', '90'] as const).map((v) => ({ value: v, label: t('days', { n: v }) }))} />
        {!isDoctor && (places.data?.length ?? 0) > 1 && <Choice label={t('place')} value={place} onChange={(v) => { setPlace(v); setDoctor(''); }} options={[{ value: '', label: t('allPlaces') }, ...places.data!.map((l) => ({ value: l.id, label: l.name }))]} />}
        {!isDoctor && active.length > 1 && <Choice label={t('doctor')} value={doctor} onChange={setDoctor} options={[{ value: '', label: t('allDoctors') }, ...active.filter((d) => !place || d.locationId === place).map((d) => ({ value: d.id, label: drShort(d) }))]} />}
        <span className="max-lg:-order-1 lg:ml-auto max-lg:order-none max-sm:-order-1"><Live updatedAt={day.dataUpdatedAt} busy={day.isFetching} onRefresh={refresh} refresh={t('refresh')} ago={() => (day.dataUpdatedAt ? t('updatedAt', { time: fmt.time(new Date(day.dataUpdatedAt)) }) : t('updating'))} /></span>
      </div>

      {docs.data && <DayPicture ref={picture} doctors={shown} week={isDoctor ? shown[0] : undefined} tag={tag} onTag={setTag} colour={colour} pick={pick} onView={setView} />}

      <div className="mt-10"><Figures cells={cells} label={t('figures')} /></div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="grid min-w-0 gap-6 lg:col-span-2">
        <div className="min-w-0" ref={trend}>
          <Panel
            title={t(`trend.${metric}`)}
            note={weekly ? t('clickWeek') : t('clickDay')}
            aside={<Choice label={t('metricLabel')} value={metric} onChange={setMetric} options={METRICS.map((m) => ({ value: m, label: t(`metric.${m}`) }))} />}
            tableLabel={t('asTable')}
            chartLabel={t('asChart')}
            table={{ head: [weekly ? t('week') : t('dayHead'), ...lines.map((l) => l.label)], rows: bins.map((_, i) => [xLong[i], ...lines.map((l) => (l.values[i] === null ? '–' : show(l.values[i] ?? 0)))]) }}
            className="h-full"
          >
            {loading ? <LoadingState rows={5} /> : series.current.isError ? <ErrorState error={series.current.error} retry={refresh} /> : bins.length === 0 ? <EmptyState title={t('noData')} /> : (
              <>
                <p className="mb-4 flex flex-wrap items-baseline gap-x-3"><b className="tabular text-4xl font-bold tracking-[-0.04em]">{headline[metric]}</b><span className="text-[0.9375rem] text-muted">{t('period', { from: fmt.date(series.from, locale), to: fmt.date(series.to, locale) })}</span></p>
                <Trend
                  label={t(`trend.${metric}`)} x={x} xLong={xLong} series={lines} busy={busy} height={280}
                  kind={metric === 'appointments' ? 'stacked' : metric === 'wait' ? 'area' : 'bar'}
                  format={show} axisFormat={metric === 'missed' ? (v) => fmt.percentRound(v, locale) : num} ticks={metric === 'appointments' ? countTicks : undefined}
                  reference={metric === 'wait' ? { value: 15, label: t('goal') } : undefined}
                  totalLabel={t('total')}
                  onPick={(i) => picture.current?.show(bins[i].from)}
                />
              </>
            )}
          </Panel>
        </div>
        <div className="min-w-0 [--heat-row:2.5rem]">
          <Panel
            title={t('hours')}
            note={t('hoursNote')}
            aside={<Choice label={t('metricLabel')} value={heatBy} onChange={setHeatBy} options={[{ value: 'load', label: t('metric.appointments') }, { value: 'wait', label: t('metric.wait') }]} />}
            tableLabel={t('asTable')}
            chartLabel={t('asChart')}
            table={{ head: [t('weekday'), ...columns.map((h) => t('hour', { h }))], rows: weekdays.map((w, r) => [t(`wd.${w}` as 'wd.1'), ...columns.map((_, c) => (grid[r][c] === null ? '–' : fmt.number(Math.round(grid[r][c]! * 10) / 10, locale)))]) }}
            className="h-full"
          >
            {loading ? <LoadingState rows={5} /> : grid.length === 0 ? <EmptyState title={t('noData')} /> : (
              <Heat
                label={t('hours')} values={grid} onPick={jump}
                rows={weekdays.map((w) => ({ key: String(w), label: t(`wd.${w}` as 'wd.1') }))}
                cols={columns.map((h) => ({ key: String(h), label: t('hour', { h }) }))}
                format={(v) => (heatBy === 'load' ? t('perHour', { n: fmt.number(Math.round(v * 10) / 10, locale) }) : min(v))}
                low={t(heatBy === 'load' ? 'quiet' : 'short')} high={t(heatBy === 'load' ? 'busy' : 'long')}
              />
            )}
          </Panel>
        </div>
        </div>
        <div className="grid min-w-0 content-start gap-6 lg:grid-rows-[auto_1fr]">
        <Panel title={t('sources')} note={t('sourcesNote')} tableLabel={t('asTable')} chartLabel={t('asChart')} table={{ head: [t('sourceHead'), t('metric.appointments')], rows: SOURCES.map((s) => [td(`source.${s.key}`), num(total[s.field])]) }}>
          {loading ? <LoadingState rows={4} /> : (
            <Split label={t('sources')} format={num} picked={onlySource || null} onPick={(key) => { setView('source', onlySource === key ? '' : key); setMetric('appointments'); }} parts={sources.map((s) => ({ key: s.key, label: td(`source.${s.key}`), value: total[s.field], color: s.color }))} />
          )}
        </Panel>
        <Panel title={t('types')} note={t('typesNote')} tableLabel={t('asTable')} chartLabel={t('asChart')} table={{ head: [t('typeHead'), t('metric.appointments')], rows: byType.map((p) => [p.label, num(p.value)]) }}>
          {loading ? <LoadingState rows={5} /> : <RankBars parts={byType.slice(0, 7)} format={num} picked={colour === 'type' && pick ? pick : null} onPick={(key) => setView('type', colour === 'type' && pick === key ? '' : key)} />}
        </Panel>
        </div>

        {me.role === 'admin' && <AdminRow from={series.from} to={series.to} scope={scope} doctor={doctor} onDoctor={setDoctor} range={range} />}
        {me.role !== 'admin' && (
          <div className={cx('min-w-0', isDoctor ? 'lg:col-span-3' : 'lg:col-span-2')}>
            <Panel title={t('next')} note={t('nextNote')} aside={<Link href={isDoctor ? '/app/mein-tag' : '/app/wartezimmer'} className="inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold hover:bg-brand-100">{t(isDoctor ? 'openMyDay' : 'openWaitingRoom')}</Link>} className="h-full">
              {board.isPending ? <LoadingState rows={4} /> : board.isError ? <ErrorState error={board.error} retry={() => board.refetch()} /> : <VisitList empty={t('nothingNext')} items={board.data.next.map((a) => ({ ...a, extra: isDoctor ? undefined : a.practitionerName }))} />}
            </Panel>
          </div>
        )}
        {me.role === 'mfa' && <WaitlistPanel />}
      </div>
      <PendingSheet open={pendingOpen} onClose={() => setPendingOpen(false)} />
    </>
  );
}

function AdminRow({ from, to, scope, doctor, onDoctor, range }: { from: string; to: string; scope: Set<string> | null; doctor: string; onDoctor: (id: string) => void; range: string }) {
  const t = useTranslations('start');
  const locale = useLocale();
  const docs = usePractitioners();
  const query = { from, to };
  const util = useQuery({ queryKey: ['reports', 'util', from, to], queryFn: () => api<{ practitionerId: string; name: string; bookedMinutes: number; capacityMinutes: number; utilization: number }[]>('/reports/utilization', { query }) });
  const effect = useQuery({ queryKey: ['reports', 'effect', from, to], queryFn: () => api<Effect>('/reports/reminder-effect', { query }) });
  const recall = useQuery({ queryKey: ['recall-campaigns'], queryFn: () => api<Campaign[]>('/recall-campaigns') });
  const sent = recall.data?.filter((c) => c.targets > 0) ?? [];
  const h = (m: number) => fmt.number(Math.round(m / 60), locale);
  const name = (id: string) => { const d = docs.data?.find((x) => x.id === id); return d ? drShort(d) : ''; };
  // Filtering by doctor keeps the others visible, so one click leads to the next.
  const rows = (util.data ?? []).filter((u) => u.capacityMinutes > 0 && (!scope || doctor || scope.has(u.practitionerId)));
  return (
    <>
      <Panel title={t('utilization')} note={t('utilizationNote')} tableLabel={t('asTable')} chartLabel={t('asChart')} table={{ head: [t('doctor'), t('utilization')], rows: rows.map((u) => [u.name, fmt.percent(u.utilization, locale)]) }}>
        {util.isPending ? <LoadingState rows={4} /> : util.isError ? <ErrorState error={util.error} /> : <Vials picked={doctor} onPick={(id) => onDoctor(doctor === id ? '' : id)} items={rows.map((u) => ({ key: u.practitionerId, name: name(u.practitionerId), share: u.utilization, note: t('hoursOf', { a: h(u.bookedMinutes), b: h(u.capacityMinutes) }) }))} />}
      </Panel>
      <Panel title={t('reminders')} note={t('remindersNote', { n: range })}>
        {effect.isPending ? <LoadingState rows={4} /> : effect.isError ? <ErrorState error={effect.error} /> : (
          <div className="grid gap-6">
            {(['withReminder', 'withoutReminder'] as const).map((k) => <PerHundred key={k} rate={effect.data[k].rate} title={t(k)} note={t('ofFinished', { a: fmt.number(effect.data[k].noShows, locale), b: fmt.number(effect.data[k].finished, locale) })} />)}
          </div>
        )}
      </Panel>
      <Panel title={t('recall')} note={t('recallNote')} aside={<Link href="/app/recall" className="inline-flex h-9 items-center rounded-full bg-surface px-4 text-sm font-semibold hover:bg-brand-100">{t('openRecall')}</Link>}>
        {recall.isPending ? <LoadingState rows={3} /> : recall.isError ? <ErrorState error={recall.error} /> : !sent.length ? <EmptyState title={t('recallNone')} /> : (
          <div className="grid gap-7">
            {sent.slice(0, 2).map((c) => (
              <div key={c.id}>
                <Link href={`/app/recall/${c.id}`} className="mb-3 block font-semibold underline-offset-4 hover:underline">{c.name}</Link>
                <Funnel steps={[{ label: t('recallTargets'), value: c.targets }, { label: t('recallSent'), value: c.sent }, { label: t('recallBooked'), value: c.booked }]} />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

function WaitlistPanel() {
  const t = useTranslations('start');
  const q = useQuery({ queryKey: ['waitlist'], queryFn: () => api<WaitlistEntry[]>('/waitlist') });
  const open = (q.data ?? []).filter((e) => e.status === 'waiting' || e.status === 'offered');
  return (
    <Panel title={t('waitlist')} note={t('waitlistPanelNote')} aside={<Link href="/app/warteliste" className="inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold hover:bg-brand-100">{t('openWaitlist')}</Link>}>
      {q.isPending ? <LoadingState rows={4} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : !open.length ? <EmptyState title={t('waitlistNone')} /> : (
        <ul className="-mx-3 grid gap-0.5">
          {open.slice(0, 7).map((e) => (
            <li key={e.id}>
              <Link href={`/app/patienten/${e.patientId}`} className="block rounded-3xl px-4 py-2.5 transition-colors hover:bg-surface">
                <span className="block font-semibold">{e.patientName}</span>
                <span className="block text-sm text-muted">{e.typeName}, {t('between', { from: fmt.dayMonth(e.earliestDate), to: fmt.dayMonth(e.latestDate) })}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

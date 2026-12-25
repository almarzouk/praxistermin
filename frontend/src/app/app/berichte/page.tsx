'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { RoleGate } from '@/components/staff-shell';
import { Figures, PerHundred, Vials, type Cell } from '@/components/start/parts';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui';
import { Choice, countTicks, Panel, RankBars, Split, Trend, useUrlState, type Series } from '@/components/viz';
import { api } from '@/lib/api';
import { addDays, fmt, today } from '@/lib/format';
import { drShort, useAction, usePractitioners } from '@/lib/hooks';

interface Overview {
  totals: { appointments: number; done: number; noShows: number; cancelled: number; online: number; phone: number };
  noShowRate: number;
  onlineShare: number;
  utilization: number;
  avgWaitMinutes: number | null;
  series: { date: string; appointments: number; noShows: number; online: number; avgWaitMinutes: number | null; utilization: number }[];
}
/** `finished` counts everything that is over: done plus not shown up. */
interface Finished { finished: number; noShows: number }
interface NoShows { byType: (Finished & { key: string })[]; byWeekday: (Finished & { key: number })[] }
interface Util { practitionerId: string; name: string; bookedMinutes: number; capacityMinutes: number; utilization: number }
interface Waits { byHour: { hour: number; avgWait: number; n: number }[] }
interface Effect { withReminder: Finished & { rate: number }; withoutReminder: Finished & { rate: number } }

const METRICS = ['appointments', 'missed', 'load', 'online', 'wait'] as const;
type Metric = (typeof METRICS)[number];
const SOURCES: Record<string, string> = { online: 'var(--viz-1)', phone: 'var(--viz-3)', walk_in: 'var(--viz-4)', recall: 'var(--viz-5)', waitlist: 'var(--viz-6)' };

const missedRate = (r: Finished) => (r.finished ? r.noShows / r.finished : 0);

function Reports() {
  const t = useTranslations('reports');
  const ts = useTranslations('start');
  const locale = useLocale();
  const router = useRouter();
  const [days, setDays] = useUrlState<'30' | '90'>('zeitraum', '30', ['30', '90']);
  const [metric, setMetric] = useUrlState<Metric>('kennzahl', 'appointments', METRICS);
  const to = addDays(today(), -1);
  const from = addDays(to, -Number(days) + 1);
  const range = { from, to };
  const key = (k: string) => ['reports', k, from, to];
  const docs = usePractitioners();
  const overview = useQuery({ queryKey: key('overview'), queryFn: () => api<Overview>('/reports/overview', { query: range }) });
  const noShows = useQuery({ queryKey: key('no-shows'), queryFn: () => api<NoShows>('/reports/no-shows', { query: range }) });
  const util = useQuery({ queryKey: key('util'), queryFn: () => api<Util[]>('/reports/utilization', { query: range }) });
  const waits = useQuery({ queryKey: key('waits'), queryFn: () => api<Waits>('/reports/wait-times', { query: range }) });
  const sources = useQuery({ queryKey: key('sources'), queryFn: () => api<{ source: string; count: number }[]>('/reports/sources', { query: range }) });
  const effect = useQuery({ queryKey: key('effect'), queryFn: () => api<Effect>('/reports/reminder-effect', { query: range }) });
  const refresh = useAction(() => api('/reports/refresh', { method: 'POST', query: range }), { success: t('refreshed'), invalidate: [['reports']] });

  const pct = (n: number) => fmt.percent(n, locale);
  const num = (n: number) => fmt.number(Math.round(n), locale);
  const min = (n: number) => t('min', { n: num(n) });
  const weekday = (n: number) => t(`wd.${n}` as 'wd.1');
  const table = { tableLabel: ts('asTable'), chartLabel: ts('asChart') };

  const o = overview.data;
  const s = o?.series ?? [];
  const cells: Cell[] = o
    ? [
        { key: 'appointments', label: t('appointments'), value: o.totals.appointments, format: num, note: t('cancelledHint', { n: o.totals.cancelled }) },
        { key: 'missed', label: t('noShowRate'), value: o.noShowRate, format: pct, note: t('noShowHint', { n: o.totals.noShows }) },
        { key: 'load', label: t('utilization'), value: o.utilization, format: pct, note: t('utilizationHint') },
        { key: 'online', label: t('onlineShare'), value: o.onlineShare, format: pct, note: t('onlineHint', { n: o.totals.online }) },
        { key: 'wait', label: t('avgWait'), value: o.avgWaitMinutes, format: min, note: t('waitByHourLead') },
      ].map((c) => ({ ...c, active: metric === c.key, onClick: () => setMetric(c.key as Metric) }))
    : [];

  const lines: Record<Metric, Series[]> = {
    appointments: [
      { key: 'online', label: t('src.online'), color: 'var(--viz-1)', values: s.map((d) => d.online) },
      { key: 'other', label: t('otherWays'), color: 'var(--viz-3)', values: s.map((d) => d.appointments - d.online) },
    ],
    missed: [{ key: 'missed', label: t('metric.missed'), color: 'var(--viz-2)', values: s.map((d) => d.noShows) }],
    load: [{ key: 'load', label: t('metric.load'), color: 'var(--viz-1)', values: s.map((d) => d.utilization) }],
    online: [{ key: 'online', label: t('metric.online'), color: 'var(--viz-1)', values: s.map((d) => (d.appointments ? d.online / d.appointments : null)) }],
    wait: [{ key: 'wait', label: t('metric.wait'), color: 'var(--viz-1)', values: s.map((d) => d.avgWaitMinutes) }],
  };
  const show = metric === 'load' || metric === 'online' ? (v: number) => fmt.percentRound(v, locale) : metric === 'wait' ? min : num;
  const xLong = s.map((d) => fmt.dayName(d.date, locale));
  const byType = [...(noShows.data?.byType ?? [])].filter((r) => r.finished > 0).sort((a, b) => missedRate(b) - missedRate(a));
  const rateRows = (rows: (Finished & { label: string })[]) => rows.map((r) => [r.label, num(r.finished), num(r.noShows), pct(missedRate(r))]);
  const rateHead = (first: string) => [first, t('finished'), t('metric.missed'), t('share')];
  const ways = [...(sources.data ?? [])].sort((a, b) => b.count - a.count).map((x) => ({ key: x.source, label: t(`src.${x.source}` as 'src.online'), value: x.count, color: SOURCES[x.source] }));
  const doctors = (util.data ?? []).filter((u) => u.capacityMinutes > 0);
  const name = (u: Util) => { const d = docs.data?.find((x) => x.id === u.practitionerId); return d ? drShort(d) : u.name; };
  const hours = (m: number) => num(m / 60);
  const busiest = (waits.data?.byHour ?? []).filter((w) => w.n > 0);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('lead', { from: fmt.date(from, locale), to: fmt.date(to, locale) })}
        actions={
          <>
            <Choice label={t('range')} value={days} onChange={setDays} options={(['30', '90'] as const).map((v) => ({ value: v, label: t('days', { n: Number(v) }) }))} />
            <Button variant="secondary" onClick={() => refresh.mutate()} loading={refresh.isPending}><RefreshCw className="size-4" aria-hidden />{t('refresh')}</Button>
          </>
        }
      />
      {overview.isPending && <LoadingState rows={6} />}
      {overview.isError && <ErrorState error={overview.error} retry={() => overview.refetch()} />}
      {o && (
        <>
          <Figures cells={cells} label={t('title')} />
          <Panel {...table} className="mt-6" title={t(`perDay.${metric}`)} note={t('perDayNote')} table={{ head: [ts('dayHead'), ...lines[metric].map((l) => l.label)], rows: s.map((_, i) => [xLong[i], ...lines[metric].map((l) => (l.values[i] === null ? '–' : show(l.values[i] ?? 0)))]) }}>
            {s.length === 0 ? <EmptyState title={ts('noData')} /> : (
              <Trend
                label={t(`perDay.${metric}`)} x={s.map((d) => fmt.dayMonth(d.date))} xLong={xLong} series={lines[metric]} height={300} busy={overview.isFetching}
                kind={metric === 'appointments' ? 'stacked' : metric === 'missed' ? 'bar' : 'area'}
                format={show} axisFormat={metric === 'wait' ? num : show} ticks={metric === 'appointments' || metric === 'missed' ? countTicks : undefined}
                reference={metric === 'wait' ? { value: 15, label: ts('goal') } : undefined} totalLabel={ts('total')}
                onPick={(i) => router.push(`/app/kalender?tag=${s[i].date}`)}
              />
            )}
          </Panel>
        </>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-6">
        <Panel {...table} className="lg:col-span-3" title={t('noShowsByType')} note={t('noShowsByTypeLead')} table={{ head: rateHead(ts('typeHead')), rows: rateRows(byType.map((r) => ({ ...r, label: r.key }))) }}>
          {noShows.isPending ? <LoadingState rows={5} /> : noShows.isError ? <ErrorState error={noShows.error} retry={() => noShows.refetch()} /> : (
            <RankBars format={pct} parts={byType.map((r) => ({ key: r.key, label: r.key, note: t('ofN', { a: num(r.noShows), b: num(r.finished) }), value: missedRate(r), color: 'var(--viz-2)' }))} max={Math.max(0.01, ...byType.map(missedRate))} />
          )}
        </Panel>
        <div className="grid min-w-0 content-start gap-6 lg:col-span-3 lg:grid-rows-[auto_1fr]">
          <Panel {...table} title={t('noShowsByWeekday')} note={t('noShowsByTypeLead')} table={{ head: rateHead(ts('weekday')), rows: rateRows((noShows.data?.byWeekday ?? []).map((r) => ({ ...r, label: weekday(r.key) }))) }}>
            {noShows.isPending ? <LoadingState rows={4} /> : noShows.isError ? <ErrorState error={noShows.error} /> : (
              <RankBars format={pct} parts={noShows.data.byWeekday.map((r) => ({ key: String(r.key), label: weekday(r.key), note: t('ofN', { a: num(r.noShows), b: num(r.finished) }), value: missedRate(r), color: 'var(--viz-2)' }))} max={Math.max(0.01, ...noShows.data.byWeekday.map(missedRate))} />
            )}
          </Panel>
          <Panel title={t('reminderEffect')} note={t('reminderEffectLead')}>
            {effect.isPending ? <LoadingState rows={3} /> : effect.isError ? <ErrorState error={effect.error} /> : (
              <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {(['withReminder', 'withoutReminder'] as const).map((k) => <PerHundred key={k} rate={effect.data[k].rate} title={t(k)} note={t('ofN', { a: num(effect.data[k].noShows), b: num(effect.data[k].finished) })} />)}
              </div>
            )}
          </Panel>
        </div>
        <Panel {...table} className="lg:col-span-4" title={t('waitByHour')} note={t('waitByHourLead')} table={{ head: [t('hourHead'), t('avgWait'), t('visits')], rows: busiest.map((w) => [ts('hour', { h: w.hour }), min(w.avgWait), num(w.n)]) }}>
          {waits.isPending ? <LoadingState rows={4} /> : waits.isError ? <ErrorState error={waits.error} /> : busiest.length === 0 ? <EmptyState title={ts('noData')} /> : (
            <Trend label={t('waitByHour')} kind="bar" height={240} x={busiest.map((w) => ts('hour', { h: w.hour }))} xLong={busiest.map((w) => `${ts('hour', { h: w.hour })}, ${t('nVisits', { n: num(w.n) })}`)} series={[{ key: 'wait', label: t('avgWait'), color: 'var(--viz-1)', values: busiest.map((w) => w.avgWait) }]} format={min} axisFormat={num} reference={{ value: 15, label: ts('goal') }} />
          )}
        </Panel>
        <Panel {...table} className="lg:col-span-2" title={t('sources')} note={ts('sourcesNote')} table={{ head: [ts('sourceHead'), t('appointments')], rows: ways.map((w) => [w.label, num(w.value)]) }}>
          {sources.isPending ? <LoadingState rows={4} /> : sources.isError ? <ErrorState error={sources.error} /> : <Split label={t('sources')} format={num} parts={ways} onPick={(k) => router.push(`/app?zeitraum=${days}&farbe=source&wahl=${k}`)} />}
        </Panel>
        <Panel {...table} className="lg:col-span-6" title={t('utilByDoctor')} note={t('utilByDoctorLead')} table={{ head: [ts('doctor'), t('utilization'), t('booked'), t('capacity')], rows: doctors.map((u) => [u.name, pct(u.utilization), min(u.bookedMinutes), min(u.capacityMinutes)]) }}>
          {util.isPending ? <LoadingState rows={4} /> : util.isError ? <ErrorState error={util.error} /> : <Vials picked="" onPick={(id) => router.push(`/app/kalender?ansicht=week&arzt=${id}`)} items={doctors.map((u) => ({ key: u.practitionerId, name: name(u), share: u.utilization, note: ts('hoursOf', { a: hours(u.bookedMinutes), b: hours(u.capacityMinutes) }) }))} />}
        </Panel>
      </div>
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin']}><Reports /></RoleGate>;
}

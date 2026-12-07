'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { HBarChart, LineChart } from '@/components/charts';
import { RoleGate } from '@/components/staff-shell';
import { Button, Card, CardHeader, ErrorState, LoadingState, PageHeader, Stat, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, fmt, today } from '@/lib/format';
import { useAction } from '@/lib/hooks';

interface Overview {
  totals: { appointments: number; done: number; noShows: number; cancelled: number; online: number; phone: number };
  noShowRate: number;
  onlineShare: number;
  utilization: number;
  avgWaitMinutes: number | null;
  series: { date: string; appointments: number; noShows: number; online: number; avgWaitMinutes: number | null; utilization: number }[];
}
interface NoShows { byType: { key: string; finished: number; noShows: number }[]; byWeekday: { key: number; finished: number; noShows: number }[] }
interface Util { practitionerId: string; name: string; appointments: number; bookedMinutes: number; capacityMinutes: number; utilization: number }
interface Waits { byHour: { hour: number; avgWait: number; n: number }[]; byPractitioner: { name: string; avgWait: number; n: number }[] }
interface Effect { withReminder: { finished: number; noShows: number; rate: number }; withoutReminder: { finished: number; noShows: number; rate: number } }

function Reports() {
  const t = useTranslations('reports');
  const locale = useLocale();
  const [days, setDays] = useState<'30' | '90'>('30');
  const to = addDays(today(), -1);
  const from = addDays(to, -Number(days) + 1);
  const range = { from, to };
  const key = (k: string) => ['reports', k, from, to];
  const overview = useQuery({ queryKey: key('overview'), queryFn: () => api<Overview>('/reports/overview', { query: range }) });
  const noShows = useQuery({ queryKey: key('no-shows'), queryFn: () => api<NoShows>('/reports/no-shows', { query: range }) });
  const util = useQuery({ queryKey: key('util'), queryFn: () => api<Util[]>('/reports/utilization', { query: range }) });
  const waits = useQuery({ queryKey: key('waits'), queryFn: () => api<Waits>('/reports/wait-times', { query: range }) });
  const sources = useQuery({ queryKey: key('sources'), queryFn: () => api<{ source: string; count: number }[]>('/reports/sources', { query: range }) });
  const effect = useQuery({ queryKey: key('effect'), queryFn: () => api<Effect>('/reports/reminder-effect', { query: range }) });
  const refresh = useAction(() => api('/reports/refresh', { method: 'POST' }), { success: t('refreshed'), invalidate: [['reports']] });
  const pct = (n: number) => fmt.percent(n, locale);
  const num = (n: number) => fmt.number(n, locale);
  const weekday = (n: number) => t(`wd.${n}` as 'wd.1');

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('lead', { from: fmt.date(from, locale), to: fmt.date(to, locale) })}
        actions={
          <>
            <Tabs label={t('range')} value={days} onChange={setDays} items={[{ value: '30', label: t('days', { n: 30 }) }, { value: '90', label: t('days', { n: 90 }) }]} />
            <Button variant="secondary" onClick={() => refresh.mutate()} loading={refresh.isPending}><RefreshCw className="size-4" aria-hidden />{t('refresh')}</Button>
          </>
        }
      />
      {overview.isPending && <LoadingState rows={6} />}
      {overview.isError && <ErrorState error={overview.error} retry={() => overview.refetch()} />}
      {overview.data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('appointments')} value={num(overview.data.totals.appointments)} hint={t('cancelledHint', { n: overview.data.totals.cancelled })} />
            <Stat label={t('noShowRate')} value={pct(overview.data.noShowRate)} hint={t('noShowHint', { n: overview.data.totals.noShows })} />
            <Stat label={t('utilization')} value={pct(overview.data.utilization)} hint={t('utilizationHint')} />
            <Stat label={t('onlineShare')} value={pct(overview.data.onlineShare)} hint={t('avgWait', { n: overview.data.avgWaitMinutes ?? 0 })} />
          </div>
          <Card className="mt-6">
            <CardHeader title={t('perDay')} />
            <div className="p-5"><LineChart label={t('perDay')} data={overview.data.series.map((s) => ({ x: s.date, y: s.appointments }))} format={(n) => t('nAppointments', { n })} /></div>
          </Card>
        </>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('noShowsByType')} description={t('noShowsByTypeLead')} />
          <div className="p-5">
            {noShows.data ? (
              <HBarChart label={t('noShowsByType')} format={pct} data={[...noShows.data.byType].map((r) => ({ label: r.key, value: r.noShows / Math.max(1, r.finished + r.noShows), hint: t('ofN', { a: r.noShows, b: r.finished + r.noShows }) })).sort((a, b) => b.value - a.value)} />
            ) : noShows.isError ? <ErrorState error={noShows.error} /> : <LoadingState rows={3} />}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('noShowsByWeekday')} />
          <div className="p-5">
            {noShows.data ? (
              <HBarChart label={t('noShowsByWeekday')} format={pct} data={noShows.data.byWeekday.map((r) => ({ label: weekday(r.key), value: r.noShows / Math.max(1, r.finished + r.noShows), hint: t('ofN', { a: r.noShows, b: r.finished + r.noShows }) }))} />
            ) : <LoadingState rows={3} />}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('utilByDoctor')} description={t('utilByDoctorLead')} />
          <div className="p-5">
            {util.data ? (
              <HBarChart label={t('utilByDoctor')} format={pct} data={util.data.map((u) => ({ label: u.name, value: u.utilization, hint: t('minutesOf', { a: num(u.bookedMinutes), b: num(u.capacityMinutes) }) }))} />
            ) : util.isError ? <ErrorState error={util.error} /> : <LoadingState rows={3} />}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('waitByHour')} description={t('waitByHourLead')} />
          <div className="p-5">
            {waits.data ? (
              <HBarChart label={t('waitByHour')} format={(n) => t('min', { n })} data={waits.data.byHour.map((w) => ({ label: `${String(w.hour).padStart(2, '0')}:00`, value: w.avgWait, hint: t('nVisits', { n: w.n }) }))} />
            ) : <LoadingState rows={3} />}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('sources')} />
          <div className="p-5">
            {sources.data ? (
              <HBarChart label={t('sources')} format={num} data={sources.data.map((s) => ({ label: t(`src.${s.source}` as 'src.online'), value: s.count }))} />
            ) : <LoadingState rows={3} />}
          </div>
        </Card>
        <Card>
          <CardHeader title={t('reminderEffect')} description={t('reminderEffectLead')} />
          <div className="grid grid-cols-2 gap-4 p-5">
            {effect.data ? (
              <>
                <div className="rounded-lg bg-surface p-4"><p className="text-sm text-muted">{t('withReminder')}</p><p className="tabular mt-1 text-3xl font-semibold text-success">{pct(effect.data.withReminder.rate)}</p><p className="text-xs text-muted">{t('ofN', { a: effect.data.withReminder.noShows, b: effect.data.withReminder.finished })}</p></div>
                <div className="rounded-lg bg-surface p-4"><p className="text-sm text-muted">{t('withoutReminder')}</p><p className="tabular mt-1 text-3xl font-semibold">{pct(effect.data.withoutReminder.rate)}</p><p className="text-xs text-muted">{t('ofN', { a: effect.data.withoutReminder.noShows, b: effect.data.withoutReminder.finished })}</p></div>
              </>
            ) : <LoadingState rows={2} />}
          </div>
        </Card>
      </div>
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin']}><Reports /></RoleGate>;
}

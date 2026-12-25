'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState, type CSSProperties } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Button, EmptyState, ErrorState, Field, Input, LinkButton, LoadingState, Modal, PageHeader, Select, StatusBadge, Tabs } from '@/components/ui';
import { useNow, useUrlState } from '@/components/viz';
import { api } from '@/lib/api';
import { addDays, berlinISO, fmt, minutesOfDay, startOfWeek, today } from '@/lib/format';
import { drName, useAction, usePractitioners } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { CalendarAppointment, Practitioner } from '@/lib/types';

interface Calendar {
  appointments: (CalendarAppointment & { typeId: string })[];
  blocks: { id: string; practitionerId: string | null; startsAt: string; endsAt: string; reason: string }[];
  absences: { id: string; practitionerId: string; startsAt: string; endsAt: string; reason: string }[];
}

const PX_PER_MIN = 2.4;
/** Shorter visits get one line instead of two. */
const TWO_LINES = 17;
const pad = (n: number) => String(n).padStart(2, '0');

/** Whole hours around everything that happens, so no screen is wasted on closed hours. */
function hoursOf(data: Calendar): [number, number] {
  const starts = [...data.appointments, ...data.blocks].map((x) => minutesOfDay(x.startsAt));
  const ends = [...data.appointments, ...data.blocks].map((x) => minutesOfDay(x.endsAt));
  return [Math.floor(Math.min(8 * 60, ...starts.filter((m) => m >= 6 * 60)) / 60) * 60, Math.ceil(Math.max(17 * 60, ...ends.filter((m) => m <= 21 * 60)) / 60) * 60];
}

function Column({ items, blocks, absent, span: [from, to], now }: { items: Calendar['appointments']; blocks: Calendar['blocks']; absent?: string; span: [number, number]; now: number | null }) {
  const t = useTranslations('calendar');
  const ts = useTranslations('status');
  const top = (iso: string) => (Math.max(from, Math.min(to, minutesOfDay(iso))) - from) * PX_PER_MIN;
  const box = (x: { startsAt: string; endsAt: string }) => ({ top: top(x.startsAt) + 1, height: Math.max(20, top(x.endsAt) - top(x.startsAt)) - 2 });
  return (
    <div className="cal-track" style={{ height: (to - from) * PX_PER_MIN }}>
      {Array.from({ length: (to - from) / 60 - 1 }, (_, i) => <i key={i} className="cal-hour" style={{ top: (i + 1) * 60 * PX_PER_MIN }} aria-hidden />)}
      {absent && <p className="cal-away">{t(`absence.${absent}` as 'absence.urlaub')}</p>}
      {blocks.map((b) => (
        <div key={b.id} className="cal-block" style={box(b)}>
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
          {b.reason}
        </div>
      ))}
      {items.map((a) => (
        <Link
          key={a.id}
          href={`/app/termine/${a.id}`}
          className="cal-visit"
          data-status={a.status}
          data-short={minutesOfDay(a.endsAt) - minutesOfDay(a.startsAt) < TWO_LINES || undefined}
          style={{ ...box(a), '--c': a.typeColor } as CSSProperties}
          title={`${fmt.time(a.startsAt)} ${a.patientName} · ${a.typeName} · ${ts(a.status as 'pending')}`}
        >
          <b className="tabular">{fmt.time(a.startsAt)}</b> <span>{a.patientName}</span>
          <small>{a.typeName}</small>
        </Link>
      ))}
      {now !== null && now > from && now < to && <i className="cal-now" style={{ top: (now - from) * PX_PER_MIN }} aria-hidden />}
    </div>
  );
}

function Hours({ span: [from, to], now }: { span: [number, number]; now: number | null }) {
  return (
    <div className="cal-hours" style={{ height: (to - from) * PX_PER_MIN }} aria-hidden>
      {Array.from({ length: (to - from) / 60 + 1 }, (_, i) => {
        const m = from + i * 60;
        return (now === null || Math.abs(now - m) > 9) && <span key={i} style={{ top: i * 60 * PX_PER_MIN }}>{m / 60}</span>;
      })}
      {now !== null && now > from && now < to && <b style={{ top: (now - from) * PX_PER_MIN }}>{pad(Math.floor(now / 60))}:{pad(now % 60)}</b>}
    </div>
  );
}

function BlockDialog({ open, onClose, doctors, date }: { open: boolean; onClose: () => void; doctors: Practitioner[]; date: string }) {
  const t = useTranslations('calendar');
  const tc = useTranslations('common');
  const [v, setV] = useState({ practitionerId: '', date, from: '12:00', to: '12:30', reason: '' });
  const save = useAction(
    () => api('/blocks', { method: 'POST', body: { practitionerId: v.practitionerId || undefined, startsAt: berlinISO(v.date, v.from), endsAt: berlinISO(v.date, v.to), reason: v.reason } }),
    { invalidate: [['calendar']], onSuccess: onClose },
  );
  return (
    <Modal open={open} onClose={onClose} title={t('blockTitle')} footer={<><Button variant="secondary" onClick={onClose}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!v.reason}>{tc('save')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('doctor')} className="sm:col-span-2">{(p) => <Select {...p} value={v.practitionerId} onChange={(e) => setV({ ...v, practitionerId: e.target.value })}><option value="">{t('wholePractice')}</option>{doctors.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}</Select>}</Field>
        <Field label={t('date')}>{(p) => <Input {...p} type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('from')}>{(p) => <Input {...p} type="time" step={300} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} />}</Field>
          <Field label={t('to')}>{(p) => <Input {...p} type="time" step={300} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} />}</Field>
        </div>
        <Field label={t('reason')} required className="sm:col-span-2">{(p) => <Input {...p} value={v.reason} maxLength={200} onChange={(e) => setV({ ...v, reason: e.target.value })} />}</Field>
      </div>
    </Modal>
  );
}

function CalendarView() {
  const t = useTranslations('calendar');
  const locale = useLocale();
  const me = useMe();
  const docs = usePractitioners();
  const [view, setView] = useUrlState<'day' | 'week'>('ansicht', 'day', ['day', 'week']);
  const [dateInUrl, setDateInUrl] = useUrlState<string>('tag', '');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateInUrl) ? dateInUrl : today();
  const setDate = (d: string) => setDateInUrl(d === today() ? '' : d);
  const own = me.data?.role === 'arzt';
  const [picked, setDoctor] = useUrlState<string>('arzt', '');
  const doctor = own ? (me.data?.practitionerId ?? '') : picked;
  const clock = useNow(30_000);
  const now = clock === null ? null : minutesOfDay(new Date(clock).toISOString());
  const [blockOpen, setBlockOpen] = useState(false);

  const from = view === 'day' ? date : startOfWeek(date);
  const to = view === 'day' ? date : addDays(from, 5);
  const weekDoctor = doctor || docs.data?.[0]?.id || '';
  const q = useQuery({
    queryKey: ['calendar', from, to, view === 'week' ? weekDoctor : doctor],
    queryFn: () => api<Calendar>('/calendar', { query: { from, to, practitionerId: (view === 'week' ? weekDoctor : doctor) || undefined } }),
    enabled: !!docs.data,
    refetchInterval: 60_000,
  });

  const doctors = useMemo(() => (docs.data ?? []).filter((d) => d.isActive && (!doctor || d.id === doctor)), [docs.data, doctor]);
  const absentOn = (pid: string, day: string) => q.data?.absences.find((a) => a.practitionerId === pid && fmt.isoDate(a.startsAt) <= day && fmt.isoDate(new Date(new Date(a.endsAt).getTime() - 1)) >= day)?.reason;
  const step = view === 'day' ? 1 : 7;
  const span = useMemo<[number, number]>(() => (q.data ? hoursOf(q.data) : [480, 1080]), [q.data]);
  const showsToday = from <= today() && to >= today();
  const visits = q.data?.appointments ?? [];
  const blocked = q.data?.blocks ?? [];
  const columns =
    view === 'day'
      ? doctors.map((d) => ({ key: d.id, name: drName(d), color: d.color, items: visits.filter((a) => a.practitionerId === d.id), blocks: blocked.filter((b) => !b.practitionerId || b.practitionerId === d.id), absent: absentOn(d.id, date) }))
      : Array.from({ length: 6 }, (_, i) => addDays(from, i)).map((day) => ({ key: day, name: '', color: '', items: visits.filter((a) => fmt.isoDate(a.startsAt) === day), blocks: blocked.filter((b) => fmt.isoDate(b.startsAt) === day), absent: absentOn(weekDoctor, day) }));

  return (
    <>
      <PageHeader
        title={t('title')}
        actions={
          can.book(me.data?.role) && (
            <>
              <Button variant="secondary" onClick={() => setBlockOpen(true)}><Lock className="size-4" aria-hidden />{t('block')}</Button>
              <LinkButton href={`/app/termine/neu?date=${date}`}><CalendarPlus className="size-4" aria-hidden />{t('new')}</LinkButton>
            </>
          )
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="flex items-center gap-2">
          <button type="button" className="round" onClick={() => setDate(addDays(date, -step))} aria-label={t('previous')}><ChevronLeft className="size-5" aria-hidden /></button>
          <button type="button" className="round" onClick={() => setDate(addDays(date, step))} aria-label={t('next')}><ChevronRight className="size-5" aria-hidden /></button>
        </div>
        <h2 className="mr-1 text-xl font-bold tracking-[-0.03em] sm:text-2xl" aria-live="polite">{view === 'day' ? fmt.dayName(date, locale) : `${fmt.dayMonth(from)} – ${fmt.date(to, locale)}`}</h2>
        {date !== today() && <Button variant="ghost" onClick={() => setDate(today())} className="hover:bg-white">{t('today')}</Button>}
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <label className="sr-only" htmlFor="cal-date">{t('date')}</label>
          <Input id="cal-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-42 border-transparent" />
          {!own && (
            <Select aria-label={t('doctor')} value={view === 'week' ? weekDoctor : doctor} onChange={(e) => setDoctor(e.target.value)} className="w-66 border-transparent">
              {view === 'day' && <option value="">{t('allDoctors')}</option>}
              {docs.data?.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}
            </Select>
          )}
          <Tabs label={t('view')} value={view} onChange={setView} items={[{ value: 'day', label: t('day') }, { value: 'week', label: t('week') }]} />
        </div>
      </div>

      {(q.isPending || docs.isPending) && <LoadingState rows={6} />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data && docs.data && (
        <>
          {/* Phones: a plain list is easier to use than a time grid. */}
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5 md:hidden">
            {q.data.appointments.length === 0 && <li><EmptyState title={t('empty')} /></li>}
            {q.data.appointments.map((a) => (
              <li key={a.id}>
                <Link href={`/app/termine/${a.id}`} className="flex items-center gap-3 rounded-full bg-white py-2.5 pr-3 pl-4">
                  <span className="h-9 w-2.5 shrink-0 rounded-full" style={{ background: a.typeColor }} aria-hidden />
                  <span className="tabular w-14 shrink-0 font-bold">{view === 'week' && <span className="block text-xs font-medium text-muted">{fmt.dateShort(a.startsAt, locale)}</span>}{fmt.time(a.startsAt)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{a.patientName}</span><span className="block truncate text-sm text-muted">{a.typeName}</span></span>
                  <StatusBadge status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto pb-2 md:block">
            <div className="cal" style={{ '--n': columns.length } as CSSProperties}>
              <span />
              {columns.map((c) => (
                <div key={c.key} className="cal-head" data-today={(view === 'week' && c.key === today()) || undefined}>
                  {view === 'week'
                    ? <button type="button" onClick={() => { setDate(c.key); setView('day'); }}>{fmt.dateShort(c.key, locale)}</button>
                    : <b><i style={{ background: c.color }} aria-hidden />{c.name}</b>}
                  <span>{c.items.length ? t('count', { n: c.items.length }) : t('none')}</span>
                </div>
              ))}
              <Hours span={span} now={showsToday ? now : null} />
              {columns.map((c) => <Column key={c.key} items={c.items} blocks={c.blocks} absent={c.absent} span={span} now={showsToday && (view === 'day' || c.key === today()) ? now : null} />)}
            </div>
          </div>
        </>
      )}
      {docs.data && <BlockDialog key={String(blockOpen)} open={blockOpen} onClose={() => setBlockOpen(false)} doctors={docs.data} date={date} />}
    </>
  );
}

export default function CalendarPage() {
  return (
    <RoleGate roles={['admin', 'mfa', 'arzt']}>
      <CalendarView />
    </RoleGate>
  );
}

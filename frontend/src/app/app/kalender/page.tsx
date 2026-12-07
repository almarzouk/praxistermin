'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Button, Card, cx, ErrorState, Field, Input, LinkButton, LoadingState, Modal, PageHeader, Select, StatusBadge, Tabs } from '@/components/ui';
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

const DAY_START = 7 * 60;
const DAY_END = 19 * 60;
const PX_PER_MIN = 1.8;
const top = (iso: string) => (Math.max(DAY_START, Math.min(DAY_END, minutesOfDay(iso))) - DAY_START) * PX_PER_MIN;
const height = (a: string, b: string) => Math.max(18, top(b) - top(a));

function Column({ items, blocks, absent, onBlockClick }: { items: Calendar['appointments']; blocks: Calendar['blocks']; absent?: string; onBlockClick?: () => void }) {
  const t = useTranslations('calendar');
  return (
    <div className="relative border-l border-line" style={{ height: (DAY_END - DAY_START) * PX_PER_MIN }}>
      {Array.from({ length: (DAY_END - DAY_START) / 60 }).map((_, i) => (
        <div key={i} className="absolute inset-x-0 border-t border-dashed border-slate-100" style={{ top: i * 60 * PX_PER_MIN }} aria-hidden />
      ))}
      {absent && (
        <div className="absolute inset-0 grid place-items-center bg-[repeating-linear-gradient(45deg,#f1f5f9,#f1f5f9_8px,#fff_8px,#fff_16px)] text-xs font-medium text-muted">
          {t(`absence.${absent}` as 'absence.urlaub')}
        </div>
      )}
      {blocks.map((b) => (
        <div key={b.id} onClick={onBlockClick} className="absolute inset-x-1 flex items-start gap-1 overflow-hidden rounded-md bg-slate-200 px-2 py-1 text-[11px] text-slate-700" style={{ top: top(b.startsAt), height: height(b.startsAt, b.endsAt) }}>
          <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
          {b.reason}
        </div>
      ))}
      {items.map((a) => (
        <Link
          key={a.id}
          href={`/app/termine/${a.id}`}
          className={cx('absolute inset-x-1 overflow-hidden rounded-md border-l-4 bg-white px-2 py-0.5 text-[11px] leading-tight shadow-sm ring-1 ring-line hover:z-10 hover:ring-brand-500', a.status === 'no_show' && 'opacity-60', a.status === 'done' && 'bg-slate-50')}
          style={{ top: top(a.startsAt), height: height(a.startsAt, a.endsAt), borderLeftColor: a.typeColor }}
          title={`${fmt.time(a.startsAt)} ${a.patientName} · ${a.typeName}`}
        >
          <span className="tabular font-semibold">{fmt.time(a.startsAt)}</span> <span className="font-medium">{a.patientName}</span>
          <span className="block truncate text-muted">{a.typeName}</span>
        </Link>
      ))}
    </div>
  );
}

function Hours() {
  return (
    <div className="relative w-12 shrink-0" style={{ height: (DAY_END - DAY_START) * PX_PER_MIN }} aria-hidden>
      {Array.from({ length: (DAY_END - DAY_START) / 60 }).map((_, i) => (
        <span key={i} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-muted" style={{ top: i * 60 * PX_PER_MIN }}>
          {i > 0 && `${String(7 + i).padStart(2, '0')}:00`}
        </span>
      ))}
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
  const [view, setView] = useState<'day' | 'week'>('day');
  const [date, setDate] = useState(today());
  const [doctor, setDoctor] = useState<string>(me.data?.role === 'arzt' ? (me.data.practitionerId ?? '') : '');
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
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => setDate(addDays(date, -step))} aria-label={t('previous')}><ChevronLeft className="size-4" aria-hidden /></Button>
          <Button variant="secondary" size="sm" onClick={() => setDate(today())}>{t('today')}</Button>
          <Button variant="secondary" size="sm" onClick={() => setDate(addDays(date, step))} aria-label={t('next')}><ChevronRight className="size-4" aria-hidden /></Button>
        </div>
        <label className="sr-only" htmlFor="cal-date">{t('date')}</label>
        <Input id="cal-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-8 w-40" />
        <p className="text-sm font-semibold" aria-live="polite">{view === 'day' ? fmt.dateLong(date, locale) : `${fmt.date(from, locale)} – ${fmt.date(to, locale)}`}</p>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {me.data?.role !== 'arzt' && (
            <Select aria-label={t('doctor')} value={doctor} onChange={(e) => setDoctor(e.target.value)} className="h-8 w-60">
              <option value="">{t('allDoctors')}</option>
              {docs.data?.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}
            </Select>
          )}
          <Tabs label={t('view')} value={view} onChange={setView} items={[{ value: 'day', label: t('day') }, { value: 'week', label: t('week') }]} />
        </div>
      </Card>

      {(q.isPending || docs.isPending) && <LoadingState rows={6} />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data && docs.data && (
        <Card className="overflow-hidden">
          {/* Mobile: a plain list is easier to use than a time grid. */}
          <ul className="divide-y divide-line md:hidden">
            {q.data.appointments.length === 0 && <li className="p-6 text-center text-sm text-muted">{t('empty')}</li>}
            {q.data.appointments.map((a) => (
              <li key={a.id}>
                <Link href={`/app/termine/${a.id}`} className="flex items-center gap-3 px-4 py-3">
                  <span className="h-10 w-1 rounded-full" style={{ background: a.typeColor }} aria-hidden />
                  <span className="tabular w-20 text-sm">{view === 'week' && <span className="block text-xs text-muted">{fmt.dateShort(a.startsAt, locale)}</span>}{fmt.time(a.startsAt)}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.patientName}</span><span className="block truncate text-xs text-muted">{a.typeName}</span></span>
                  <StatusBadge status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            {view === 'day' ? (
              <div className="min-w-[640px]">
                <div className="flex border-b border-line bg-surface">
                  <div className="w-12 shrink-0" />
                  {doctors.map((d) => (
                    <div key={d.id} className="flex flex-1 items-center gap-2 border-l border-line px-3 py-2 text-sm font-semibold">
                      <span className="size-2.5 rounded-full" style={{ background: d.color }} aria-hidden />
                      {drName(d)}
                    </div>
                  ))}
                </div>
                <div className="flex pt-2 pb-4">
                  <Hours />
                  {doctors.map((d) => (
                    <div key={d.id} className="flex-1">
                      <Column items={q.data.appointments.filter((a) => a.practitionerId === d.id)} blocks={q.data.blocks.filter((b) => !b.practitionerId || b.practitionerId === d.id)} absent={absentOn(d.id, date)} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="min-w-[760px]">
                <div className="flex border-b border-line bg-surface">
                  <div className="w-12 shrink-0" />
                  {Array.from({ length: 6 }).map((_, i) => {
                    const day = addDays(from, i);
                    return (
                      <button key={day} onClick={() => { setDate(day); setView('day'); }} className={cx('flex-1 border-l border-line px-3 py-2 text-left text-sm font-semibold hover:bg-white', day === today() && 'text-brand-700')}>
                        {fmt.dateShort(day, locale)}
                      </button>
                    );
                  })}
                </div>
                <div className="flex pt-2 pb-4">
                  <Hours />
                  {Array.from({ length: 6 }).map((_, i) => {
                    const day = addDays(from, i);
                    return (
                      <div key={day} className="flex-1">
                        <Column items={q.data.appointments.filter((a) => fmt.isoDate(a.startsAt) === day)} blocks={q.data.blocks.filter((b) => fmt.isoDate(b.startsAt) === day)} absent={absentOn(weekDoctor, day)} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Card>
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

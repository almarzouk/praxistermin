'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { api } from '@/lib/api';
import { addDays, fmt, today } from '@/lib/format';
import type { AppointmentStatus, CalendarAppointment } from '@/lib/types';
import { cx, EmptyState, ErrorState, LoadingState, StatusBadge } from '../ui';
import { Sheet, Spark, useCountUp } from '../viz';

export interface Cell {
  key: string;
  label: string;
  value: number | null;
  format?: (v: number) => string;
  note?: ReactNode;
  trend?: number[];
  tone?: 'bad';
  href?: string;
  onClick?: () => void;
  active?: boolean;
}

function Value({ value, format = String }: { value: number; format?: (v: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

/** All key figures in one long capsule. On start pages every part leads somewhere: to a list, or to the chart behind the number. */
export function Figures({ cells, label }: { cells: Cell[]; label: string }) {
  return (
    <ul aria-label={label} className="figures" style={{ '--n': cells.length } as React.CSSProperties}>
      {cells.map((c) => {
        const body = (
          <>
            <span className="text-[0.9375rem] font-medium text-muted">{c.label}</span>
            <span className={cx('tabular text-[2.125rem] leading-none whitespace-nowrap sm:text-[2.75rem] font-bold tracking-[-0.045em]', c.tone === 'bad' && 'text-danger')}>{c.value === null ? '–' : <Value value={c.value} format={c.format} />}</span>
            <span className="flex min-h-5 items-end justify-between gap-3 text-sm text-muted">
              <span>{c.note}</span>
              {c.trend && c.trend.length > 1 && <span className="max-sm:hidden"><Spark values={c.trend} color="var(--viz-1)" width={72} height={28} /></span>}
            </span>
          </>
        );
        return <li key={c.key}>{c.href ? <Link href={c.href}>{body}</Link> : c.onClick ? <button type="button" aria-pressed={c.active} onClick={c.onClick}>{body}</button> : <div>{body}</div>}</li>;
      })}
    </ul>
  );
}

/** Vials that fill with booked time. */
export function Vials({ items, picked, onPick }: { items: { key: string; name: string; share: number; note: string }[]; picked: string; onPick: (key: string) => void }) {
  const locale = useLocale();
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-x-1 gap-y-5">
      {items.map((d) => (
        <li key={d.key} className="min-w-0">
          <button type="button" aria-pressed={picked === d.key} onClick={() => onPick(d.key)} className="vial" data-off={(picked && picked !== d.key) || undefined}>
            <span className="tabular text-2xl font-bold tracking-[-0.03em]">{fmt.percentRound(d.share, locale)}</span>
            <span className="vial-glass" aria-hidden><i style={{ height: `${Math.min(100, d.share * 100)}%` }} /></span>
            <span className="text-sm leading-tight font-semibold">{d.name}</span>
            <span className="text-[0.8125rem] leading-tight text-muted">{d.note}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A rate you can count: one hundred appointments, the empty ones are those nobody came to. */
export function PerHundred({ rate, title, note }: { rate: number; title: string; note: string }) {
  const locale = useLocale();
  const missed = Math.round(rate * 100);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <span className="tabular text-2xl font-bold tracking-[-0.03em]">{fmt.percent(rate, locale)}</span>
      </p>
      <span className="hundred" aria-hidden>{Array.from({ length: 100 }, (_, i) => <i key={i} data-missed={i >= 100 - missed || undefined} />)}</span>
      <p className="mt-2 text-sm text-muted">{note}</p>
    </div>
  );
}

/** Each step of a campaign is a shorter capsule than the one before. */
export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const locale = useLocale();
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="grid gap-2.5">
      {steps.map((s, i) => (
        <li key={s.label}>
          <span className="flex items-baseline justify-between gap-3 text-[0.9375rem]"><span>{s.label}</span><b className="tabular">{fmt.number(s.value, locale)}{i > 0 && <span className="ml-2 font-medium text-muted">{fmt.percentRound(s.value / top, locale)}</span>}</b></span>
          <span className="mt-1 block h-5 rounded-full bg-surface" aria-hidden><i className="block h-full min-w-5 rounded-full transition-[width] duration-500" style={{ width: `${(s.value / top) * 100}%`, background: ['var(--color-brand-300)', 'var(--color-brand-500)', '#0c5a62'][i] }} /></span>
        </li>
      ))}
    </ol>
  );
}

export function VisitList({ items, empty }: { items: { id: string; startsAt: string; status: AppointmentStatus; patientName: string; typeName: string; extra?: string }[]; empty: string }) {
  if (!items.length) return <EmptyState title={empty} />;
  return (
    <ul className="-mx-3 grid grid-cols-[minmax(0,1fr)] gap-0.5">
      {items.map((a) => (
        <li key={a.id}>
          <Link href={`/app/termine/${a.id}`} className="flex items-center gap-4 rounded-full py-2.5 pr-3 pl-3 transition-colors hover:bg-surface">
            <span className="tabular grid h-9 w-16 shrink-0 place-items-center rounded-full bg-brand-100 text-[0.9375rem] font-bold">{fmt.time(a.startsAt)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{a.patientName}</span>
              <span className="block truncate text-sm text-muted">{a.typeName}{a.extra ? ` · ${a.extra}` : ''}</span>
            </span>
            <StatusBadge status={a.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Online requests that still need the confirmation click of the patient. Loaded only when opened. */
export function PendingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('start');
  const tc = useTranslations('common');
  const locale = useLocale();
  const from = today();
  const q = useQuery({ queryKey: ['calendar', 'pending', from], queryFn: async () => (await api<{ appointments: CalendarAppointment[] }>('/calendar', { query: { from, to: addDays(from, 60) } })).appointments.filter((a) => a.status === 'pending' && Date.parse(a.startsAt) >= Date.now()), enabled: open });
  const items = q.data ?? [];
  return (
    <Sheet open={open} onClose={onClose} title={t('pendingTitle')} note={t('pendingText')} close={tc('close')}>
      <div className="pt-3">
        {q.isPending ? <LoadingState rows={3} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <VisitList empty={t('pendingNone')} items={items.map((a) => ({ ...a, extra: fmt.dateShort(a.startsAt, locale) }))} />}
      </div>
    </Sheet>
  );
}

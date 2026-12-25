'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, DoorOpen, LogOut, Megaphone, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { fmt, minutesOfDay } from '@/lib/format';
import { useAction, useLocations, useRooms } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { Board, QueueItem } from '@/lib/types';
import { minuteReader, type Visit } from './day/model';
import { WaitingRoom } from './day/waiting-room';
import { Figures } from './start/parts';
import { Badge, Button, cx, EmptyState, ErrorState, LoadingState, PageHeader, Select } from './ui';
import { Choice, useNow } from './viz';

/** Live board: server-sent events trigger a refetch, polling is the fallback. */
export function useLiveQueue(locationId: string) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  useEffect(() => {
    const es = new EventSource('/api/v1/queue/stream');
    es.onopen = () => setLive(true);
    es.addEventListener('queue', () => qc.invalidateQueries({ queryKey: ['queue'] }));
    es.onerror = () => setLive(false);
    return () => es.close();
  }, [qc]);
  const q = useQuery({ queryKey: ['queue', locationId], queryFn: () => api<Board>('/queue', { query: { locationId: locationId || undefined } }), refetchInterval: live ? 120_000 : 20_000 });
  return { ...q, live };
}


function Row({ item, columns }: { item: QueueItem; columns: 'expected' | 'waiting' | 'called' | 'done' }) {
  const t = useTranslations('queue');
  const me = useMe();
  const rooms = useRooms();
  const [room, setRoom] = useState('');
  const inv = [['queue'], ['dashboard'], ['calendar']];
  const staff = can.book(me.data?.role);
  const checkIn = useAction(() => api('/check-ins', { method: 'POST', body: { appointmentId: item.appointmentId } }), { success: t('checkedIn'), invalidate: inv });
  const call = useAction(() => api(`/queue/${item.queueId}/call`, { method: 'POST', body: { roomId: room || undefined } }), { success: t('called', { n: item.callNumber ?? 0 }), invalidate: inv });
  const start = useAction(() => api(`/queue/${item.queueId}/start`, { method: 'POST' }), { invalidate: inv });
  const finish = useAction(() => api(`/queue/${item.queueId}/finish`, { method: 'POST' }), { invalidate: inv });
  const left = useAction(() => api(`/queue/${item.queueId}/left`, { method: 'POST' }), { invalidate: inv });
  const mine = me.data?.role !== 'arzt' || me.data.practitionerId === item.practitionerId;

  const waited = columns === 'waiting' ? item.waitMinutes : null;
  return (
    <li data-panel className="min-w-0 rounded-[1.375rem] bg-white p-2.5">
      <div className="flex items-center gap-3">
        <span className={cx('tabular grid h-10 min-w-12 shrink-0 place-items-center rounded-full px-2 font-bold', item.callNumber === null ? 'bg-surface text-sm' : columns === 'waiting' ? 'bg-ink text-white' : columns === 'called' ? 'bg-brand-300' : 'bg-surface')}>{item.callNumber ?? fmt.time(item.startsAt)}</span>
        <div className="min-w-0 flex-1 leading-tight">
          <Link href={`/app/termine/${item.appointmentId}`} className="block truncate font-semibold underline-offset-4 hover:underline">{item.patientName}</Link>
          <p className="mt-0.5 truncate text-sm text-muted" title={`${item.typeName} · ${item.practitionerName}`}>
            {item.callNumber !== null && <><span className="tabular">{fmt.time(item.startsAt)}</span> · </>}{item.typeName}
          </p>
        </div>
        {waited !== null && <Badge className={cx('tabular h-7 text-ink!', waited >= 30 ? 'bg-coral!' : waited >= 15 ? 'bg-[#ffb52e]!' : 'bg-[#ffe9ad]!')}>{t('minutes', { n: waited })}</Badge>}
        {columns === 'called' && <Badge className="max-w-28" tone={item.queueStatus === 'in_room' ? 'brand' : 'amber'}>{item.roomName ?? t(`qs.${item.queueStatus}` as 'qs.called')}</Badge>}
        {columns === 'done' && (item.status === 'no_show' || item.queueStatus === 'left') && <Badge tone={item.status === 'no_show' ? 'red' : 'gray'}>{t(`end.${item.status === 'no_show' ? 'no_show' : 'left'}`)}</Badge>}
      </div>
      {columns === 'expected' && staff && item.status === 'confirmed' && (
        <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => checkIn.mutate()} loading={checkIn.isPending}>
          <UserCheck className="size-4" aria-hidden />{t('checkIn')}
        </Button>
      )}
      {columns === 'waiting' && mine && (
        <div className="mt-2 flex gap-1.5">
          <Select aria-label={t('room')} value={room} onChange={(e) => setRoom(e.target.value)} className="h-9 min-w-0 flex-1 text-sm">
            <option value="">{t('noRoom')}</option>
            {rooms.data?.filter((r) => r.isActive && r.locationId === item.locationId).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
          <Button size="sm" onClick={() => call.mutate()} loading={call.isPending}><Megaphone className="size-4" aria-hidden />{t('call')}</Button>
          {staff && <Button size="sm" variant="ghost" className="w-9 px-0" onClick={() => left.mutate()} aria-label={t('left')} title={t('left')}><LogOut className="size-4" aria-hidden /></Button>}
        </div>
      )}
      {columns === 'called' && mine && (
        <div className="mt-2 flex gap-1.5">
          {item.queueStatus === 'called' && <Button size="sm" variant="secondary" className="flex-1" onClick={() => start.mutate()} loading={start.isPending}><DoorOpen className="size-4" aria-hidden />{t('start')}</Button>}
          <Button size="sm" className="flex-1" onClick={() => finish.mutate()} loading={finish.isPending}>{t('finish')}</Button>
        </div>
      )}
    </li>
  );
}

/** The board as visits of the day picture, so the seats look the same everywhere. */
function toVisits(items: QueueItem[], date: string): Visit[] {
  const at = minuteReader(date);
  const opt = (iso: string | null) => (iso ? at(iso) : null);
  return items.map((i) => ({
    id: i.appointmentId, lane: i.practitionerId, start: at(i.startsAt), end: at(i.endsAt), arrived: opt(i.arrivedAt), called: opt(i.calledAt), finished: null,
    label: i.patientName, type: i.typeName, typeId: i.typeName, color: i.typeColor, source: 'online', status: i.status, number: i.callNumber, room: i.roomName, href: `/app/termine/${i.appointmentId}`,
  }));
}

export function QueueBoard({ title, lead, practitionerId }: { title: string; lead: string; practitionerId?: string | null }) {
  const t = useTranslations('queue');
  const locale = useLocale();
  const me = useMe();
  const locations = useLocations();
  const [location, setLocation] = useState<string>('');
  const q = useLiveQueue(location);
  const now = useNow(20_000);
  const callNext = useAction(() => api('/queue/call-next', { method: 'POST', body: {} }), { success: t('calledNext'), invalidate: [['queue']] });
  const code = useQuery({
    queryKey: ['check-in-code', location || locations.data?.[0]?.id],
    queryFn: () => api<{ code: string; validUntil: string }>(`/locations/${location || locations.data![0].id}/check-in-code`),
    enabled: can.book(me.data?.role) && !!locations.data?.length,
  });

  if (!q.data) return (
    <>
      <PageHeader title={title} description={lead} />
      {q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : <LoadingState rows={6} />}
    </>
  );
  const items = q.data.items.filter((i) => !practitionerId || i.practitionerId === practitionerId);
  const expected = items.filter((i) => !i.queueStatus && i.status !== 'no_show');
  const waiting = items.filter((i) => i.queueStatus === 'waiting');
  const called = items.filter((i) => i.queueStatus === 'called' || i.queueStatus === 'in_room');
  const done = items.filter((i) => i.queueStatus === 'done' || i.queueStatus === 'left' || i.status === 'no_show');
  const cols = [
    { key: 'expected' as const, colour: 'bg-brand-200', title: t('expected'), items: expected },
    { key: 'waiting' as const, colour: 'bg-sun', title: t('waiting'), items: waiting },
    { key: 'called' as const, colour: 'bg-brand-500', title: t('inRoom'), items: called },
    { key: 'done' as const, colour: 'bg-[#0c5a62]', title: t('done'), items: done },
  ];

  const stats = q.data.stats;
  return (
    <>
      <PageHeader
        title={title}
        description={lead}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span className="inline-flex h-11 items-center gap-2 text-sm font-semibold">
              <span className={cx('size-2.5 rounded-full', q.live ? 'breathe bg-success' : 'bg-slate-400')} aria-hidden />
              {q.live ? t('live') : t('polling')}
            </span>
            {code.data && (
              <span className="inline-flex h-11 items-center gap-2 text-[0.9375rem]">
                {t('todayCode')} <strong className="tabular rounded-full bg-white px-4 py-1.5 text-base font-bold tracking-[0.16em]">{code.data.code}</strong>
              </span>
            )}
            {(locations.data?.length ?? 0) > 1 && <Choice label={t('location')} value={location} onChange={setLocation} options={[{ value: '', label: t('allLocations') }, ...locations.data!.map((l) => ({ value: l.id, label: l.name }))]} />}
            {me.data?.role === 'arzt' && (
              <Button size="lg" onClick={() => callNext.mutate()} loading={callNext.isPending}>
                <BellRing className="size-5" aria-hidden />{t('callNext')}
              </Button>
            )}
          </div>
        }
      />
      {now !== null && <div className="mb-8"><WaitingRoom visits={toVisits(items, q.data.date)} t={minutesOfDay(new Date(now).toISOString())} known={1440} names seats={practitionerId ? 10 : 14} /></div>}
      <Figures label={t('title')} cells={[
        { key: 'expected', label: t('statExpected'), value: practitionerId ? expected.length : stats.expected },
        { key: 'waiting', label: t('statWaiting'), value: practitionerId ? waiting.length : stats.waiting, note: stats.longestWaitMinutes > 0 ? t('longest', { n: stats.longestWaitMinutes }) : undefined, tone: stats.longestWaitMinutes >= 30 ? 'bad' : undefined },
        { key: 'avg', label: t('statAvg'), value: stats.avgWaitMinutes, format: (n) => t('minutes', { n }) },
        { key: 'done', label: t('statDone'), value: stats.done, note: t('noShows', { n: stats.noShow }) },
      ]} />
      <div className="mt-8 grid gap-x-5 gap-y-8 md:grid-cols-2 xl:grid-cols-4">
        {cols.map((c) => (
          <section key={c.key} aria-labelledby={`board-${c.key}`} className="min-w-0">
            <h2 id={`board-${c.key}`} className="mb-3 flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <i className={cx('h-5 w-2 rounded-full', c.colour)} aria-hidden />
              {c.title}
              <span className="tabular font-medium text-muted">{c.items.length}</span>
            </h2>
            {c.items.length === 0 ? (
              <div className="rounded-[1.75rem] bg-white/45"><EmptyState title={t('emptyColumn')} /></div>
            ) : (
              <ul className="grid max-h-[70vh] grid-cols-1 gap-1.5 overflow-y-auto rounded-[1.375rem]" tabIndex={0} aria-labelledby={`board-${c.key}`}>
                {c.items.map((i) => <Row key={i.appointmentId} item={i} columns={c.key} />)}
              </ul>
            )}
          </section>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">{t('dateNote', { date: fmt.dateLong(q.data.date, locale) })}</p>
    </>
  );
}

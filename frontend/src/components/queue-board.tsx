'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, DoorOpen, LogOut, Megaphone, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import { useAction, useLocations, useRooms } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { Board, QueueItem } from '@/lib/types';
import { Badge, Button, Card, cx, EmptyState, ErrorState, LoadingState, Select, Stat } from './ui';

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

function waitTone(min: number | null) {
  if (min === null) return 'gray' as const;
  return min >= 30 ? ('red' as const) : min >= 15 ? ('amber' as const) : ('green' as const);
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

  return (
    <li className="rounded-lg border border-line bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">
            {item.callNumber !== null && <span className="tabular mr-2 rounded bg-ink px-1.5 py-0.5 text-xs font-bold text-white">{item.callNumber}</span>}
            <Link href={`/app/termine/${item.appointmentId}`} className="hover:underline">{item.patientName}</Link>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            <span className="tabular">{fmt.time(item.startsAt)}</span> · {item.typeName} · {item.practitionerName}
          </p>
        </div>
        {columns === 'waiting' && item.waitMinutes !== null && <Badge tone={waitTone(item.waitMinutes)}>{t('minutes', { n: item.waitMinutes })}</Badge>}
        {columns === 'called' && <Badge tone={item.queueStatus === 'in_room' ? 'brand' : 'purple'}>{item.roomName ?? t(`qs.${item.queueStatus}` as 'qs.called')}</Badge>}
        {columns === 'done' && <Badge tone={item.status === 'no_show' ? 'red' : 'green'}>{t(`end.${item.status === 'no_show' ? 'no_show' : item.queueStatus === 'left' ? 'left' : 'done'}` as 'end.done')}</Badge>}
      </div>
      {columns === 'expected' && staff && item.status === 'confirmed' && (
        <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => checkIn.mutate()} loading={checkIn.isPending}>
          <UserCheck className="size-4" aria-hidden />{t('checkIn')}
        </Button>
      )}
      {columns === 'waiting' && mine && (
        <div className="mt-2 flex gap-2">
          <Select aria-label={t('room')} value={room} onChange={(e) => setRoom(e.target.value)} className="h-8 flex-1 text-xs">
            <option value="">{t('noRoom')}</option>
            {rooms.data?.filter((r) => r.isActive && r.locationId === item.locationId).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
          <Button size="sm" onClick={() => call.mutate()} loading={call.isPending}><Megaphone className="size-4" aria-hidden />{t('call')}</Button>
          {staff && <Button size="sm" variant="ghost" onClick={() => left.mutate()} aria-label={t('left')} title={t('left')}><LogOut className="size-4" aria-hidden /></Button>}
        </div>
      )}
      {columns === 'called' && mine && (
        <div className="mt-2 flex gap-2">
          {item.queueStatus === 'called' && <Button size="sm" variant="secondary" className="flex-1" onClick={() => start.mutate()} loading={start.isPending}><DoorOpen className="size-4" aria-hidden />{t('start')}</Button>}
          <Button size="sm" className="flex-1" onClick={() => finish.mutate()} loading={finish.isPending}>{t('finish')}</Button>
        </div>
      )}
    </li>
  );
}

export function QueueBoard({ practitionerId }: { practitionerId?: string | null }) {
  const t = useTranslations('queue');
  const locale = useLocale();
  const me = useMe();
  const locations = useLocations();
  const [location, setLocation] = useState('');
  const q = useLiveQueue(location);
  const callNext = useAction(() => api('/queue/call-next', { method: 'POST', body: {} }), { success: t('calledNext'), invalidate: [['queue']] });
  const code = useQuery({
    queryKey: ['check-in-code', location || locations.data?.[0]?.id],
    queryFn: () => api<{ code: string; validUntil: string }>(`/locations/${location || locations.data![0].id}/check-in-code`),
    enabled: can.book(me.data?.role) && !!locations.data?.length,
  });

  if (q.isPending) return <LoadingState rows={6} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const items = q.data.items.filter((i) => !practitionerId || i.practitionerId === practitionerId);
  const expected = items.filter((i) => !i.queueStatus && i.status !== 'no_show');
  const waiting = items.filter((i) => i.queueStatus === 'waiting');
  const called = items.filter((i) => i.queueStatus === 'called' || i.queueStatus === 'in_room');
  const done = items.filter((i) => i.queueStatus === 'done' || i.queueStatus === 'left' || i.status === 'no_show');
  const cols = [
    { key: 'expected' as const, title: t('expected'), items: expected },
    { key: 'waiting' as const, title: t('waiting'), items: waiting },
    { key: 'called' as const, title: t('inRoom'), items: called },
    { key: 'done' as const, title: t('done'), items: done },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {(locations.data?.length ?? 0) > 1 && (
          <Select aria-label={t('location')} value={location} onChange={(e) => setLocation(e.target.value)} className="h-9 w-56">
            <option value="">{t('allLocations')}</option>
            {locations.data!.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        )}
        <span className={cx('inline-flex items-center gap-1.5 text-xs font-medium', q.live ? 'text-success' : 'text-muted')}>
          <span className={cx('size-2 rounded-full', q.live ? 'bg-success animate-pulse' : 'bg-slate-300')} aria-hidden />
          {q.live ? t('live') : t('polling')}
        </span>
        {code.data && (
          <span className="text-sm text-muted">
            {t('todayCode')} <strong className="tabular font-mono text-base tracking-widest text-ink">{code.data.code}</strong>
          </span>
        )}
        {me.data?.role === 'arzt' && (
          <Button className="ml-auto" onClick={() => callNext.mutate()} loading={callNext.isPending}>
            <BellRing className="size-4" aria-hidden />{t('callNext')}
          </Button>
        )}
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t('statExpected')} value={q.data.stats.expected} />
        <Stat label={t('statWaiting')} value={q.data.stats.waiting} hint={q.data.stats.longestWaitMinutes ? t('longest', { n: q.data.stats.longestWaitMinutes }) : undefined} tone={q.data.stats.longestWaitMinutes >= 30 ? 'danger' : undefined} />
        <Stat label={t('statAvg')} value={q.data.stats.avgWaitMinutes === null ? '—' : t('minutes', { n: q.data.stats.avgWaitMinutes })} />
        <Stat label={t('statDone')} value={q.data.stats.done} hint={t('noShows', { n: q.data.stats.noShow })} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cols.map((c) => (
          <Card key={c.key} className="bg-surface p-3">
            <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">
              {c.title}
              <Badge>{c.items.length}</Badge>
            </h2>
            {c.items.length === 0 ? (
              <EmptyState title={t('emptyColumn')} />
            ) : (
              <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
                {c.items.map((i) => <Row key={i.appointmentId} item={i} columns={c.key} />)}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">{t('dateNote', { date: fmt.dateLong(q.data.date, locale) })}</p>
    </>
  );
}

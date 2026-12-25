'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { SlotPicker } from '@/components/slot-picker';
import { DoctorDayStrip } from '@/components/tracks';
import { Badge, Button, Card, CardHeader, Checkbox, ConfirmDialog, ErrorState, Field, LoadingState, Modal, PageHeader, StatusBadge, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { channelName, fmt } from '@/lib/format';
import { drName, useAction, usePractitioners } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { AppointmentStatus, Slot } from '@/lib/types';

interface Detail {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  source: string;
  insuranceType: string | null;
  orgNote: string | null;
  cancelReason: string | null;
  reminderSentAt: string | null;
  seriesId: string | null;
  appointmentTypeId: string;
  practitionerId: string;
  type: { name: string; nameEn: string; durationMinutes: number; color: string };
  practitioner: { id: string; name: string };
  patient: { id: string; firstName: string; lastName: string; patientNumber: string; birthDate: string; insuranceType: string } | null;
  room: { name: string } | null;
  events: { id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }[];
  notifications: { id: string; kind: string; channel: string; status: string; skipReason: string | null; createdAt: string }[];
  queue: { callNumber: number; status: string } | null;
}

export default function AppointmentPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('appointment');
  const ts = useTranslations('status');
  const tn = useTranslations('notifications');
  const locale = useLocale();
  const me = useMe();
  const docs = usePractitioners();
  const q = useQuery({ queryKey: ['appointment', id], queryFn: () => api<Detail>(`/appointments/${id}`) });
  const inv = [['appointment', id], ['calendar'], ['dashboard'], ['queue']];
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [moveOpen, setMoveOpen] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notify, setNotify] = useState(true);

  const status = useAction((s: string) => api(`/appointments/${id}/status`, { method: 'POST', body: { status: s } }), { invalidate: inv });
  const checkIn = useAction(() => api('/check-ins', { method: 'POST', body: { appointmentId: id } }), { success: t('checkedIn'), invalidate: inv });
  const cancel = useAction(() => api(`/appointments/${id}/cancel`, { method: 'POST', body: { reason: reason || undefined } }), { success: t('cancelled'), invalidate: inv, onSuccess: () => setCancelOpen(false) });
  const move = useAction(() => api(`/appointments/${id}/move`, { method: 'POST', body: { start: slot!.start, practitionerId: slot!.practitionerId, notify } }), { success: t('moved'), invalidate: inv, onSuccess: () => { setMoveOpen(false); setSlot(null); } });

  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const a = q.data;
  const writable = can.book(me.data?.role);
  const open = a.status === 'pending' || a.status === 'confirmed';
  const names = Object.fromEntries((docs.data ?? []).map((d) => [d.id, drName(d)]));
  const isToday = fmt.isoDate(a.startsAt) === fmt.isoDate(new Date());

  return (
    <>
      <PageHeader
        back={{ href: '/app/kalender', label: t('back') }}
        title={<span className="flex flex-wrap items-center gap-3">{locale === 'en' ? a.type.nameEn : a.type.name}<StatusBadge status={a.status} /></span>}
        description={`${fmt.dateLong(a.startsAt, locale)}, ${fmt.time(a.startsAt)} – ${fmt.time(a.endsAt)} · ${a.practitioner.name}`}
        actions={
          <>
            {writable && a.status === 'confirmed' && isToday && <Button onClick={() => checkIn.mutate()} loading={checkIn.isPending}>{t('checkIn')}</Button>}
            {writable && a.status === 'pending' && <Button onClick={() => status.mutate('confirmed')} loading={status.isPending}>{t('confirm')}</Button>}
            {['confirmed', 'arrived', 'in_room'].includes(a.status) && new Date(a.startsAt) <= new Date() && (
              <>
                {a.status !== 'confirmed' && <Button variant="secondary" onClick={() => status.mutate('done')}>{t('markDone')}</Button>}
                {a.status === 'confirmed' && <Button variant="secondary" onClick={() => status.mutate('no_show')}>{t('markNoShow')}</Button>}
              </>
            )}
            {writable && open && <Button variant="secondary" onClick={() => setMoveOpen(true)}>{t('move')}</Button>}
            {writable && open && <Button variant="danger" onClick={() => setCancelOpen(true)}>{t('cancel')}</Button>}
          </>
        }
      />
      <div className="mt-2 mb-9"><DoctorDayStrip id={a.id} startsAt={a.startsAt} endsAt={a.endsAt} practitionerId={a.practitionerId} /></div>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title={t('details')} />
            <dl className="grid gap-x-6 gap-y-5 px-6 pt-1 pb-6 text-[0.9375rem] sm:grid-cols-2">
              <div><dt className="text-muted">{t('patient')}</dt><dd className="text-[1.0625rem] font-semibold">{a.patient ? <Link className="text-brand-700 hover:underline" href={`/app/patienten/${a.patient.id}`}>{a.patient.lastName}, {a.patient.firstName}</Link> : t('anonymized')}</dd>{a.patient && <dd className="text-xs text-muted">{a.patient.patientNumber} · {fmt.birth(a.patient.birthDate)}</dd>}</div>
              <div><dt className="text-muted">{t('insurance')}</dt><dd className="text-[1.0625rem] font-semibold">{a.insuranceType ? t(`ins.${a.insuranceType}` as 'ins.gkv') : '–'}</dd></div>
              <div><dt className="text-muted">{t('source')}</dt><dd className="text-[1.0625rem] font-semibold">{t(`src.${a.source}` as 'src.online')}</dd></div>
              <div><dt className="text-muted">{t('room')}</dt><dd className="text-[1.0625rem] font-semibold">{a.room?.name ?? '–'}</dd></div>
              <div><dt className="text-muted">{t('reminder')}</dt><dd className="text-[1.0625rem] font-semibold">{a.reminderSentAt ? fmt.dateTime(a.reminderSentAt, locale) : t('noReminder')}</dd></div>
              {a.queue && <div><dt className="text-muted">{t('callNumber')}</dt><dd className="text-[1.0625rem] font-semibold">{a.queue.callNumber} <Badge>{t(`q.${a.queue.status}` as 'q.waiting')}</Badge></dd></div>}
              {a.seriesId && <div><dt className="text-muted">{t('series')}</dt><dd><Badge tone="purple">{t('partOfSeries')}</Badge></dd></div>}
              {a.orgNote && <div className="sm:col-span-2"><dt className="text-muted">{t('note')}</dt><dd>{a.orgNote}</dd></div>}
              {a.cancelReason && <div className="sm:col-span-2"><dt className="text-muted">{t('cancelReason')}</dt><dd>{a.cancelReason}</dd></div>}
            </dl>
          </Card>
          <Card>
            <CardHeader title={t('messages')} />
            {a.notifications.length === 0 ? <p className="px-6 pb-6 text-[0.9375rem] text-muted">{t('noMessages')}</p> : (
              <ul className="divide-y divide-line">
                {a.notifications.map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-3 px-6 py-3.5 text-[0.9375rem]">
                    <span>{tn(`kind.${n.kind}` as 'kind.reminder')} <span className="text-muted">· {channelName(n.channel)}</span></span>
                    <span className="flex items-center gap-2 text-xs text-muted">{fmt.dateTime(n.createdAt, locale)} <Badge tone={n.status === 'sent' ? 'green' : n.status === 'skipped' ? 'amber' : n.status === 'failed' ? 'red' : 'gray'}>{tn(`status.${n.status}` as 'status.sent')}</Badge></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader title={t('history')} />
          <ol className="space-y-4 px-6 pt-1 pb-6">
            {a.events.map((e) => (
              <li key={e.id} className="relative pl-7 text-[0.9375rem] not-last:before:absolute not-last:before:top-6 not-last:before:-bottom-4 not-last:before:left-[5px] not-last:before:w-0.5 not-last:before:rounded-full not-last:before:bg-brand-200">
                <span className="absolute top-0.5 left-0 h-5 w-3 rounded-full bg-brand-500" aria-hidden />
                <p className="font-bold">{ts(e.toStatus as 'pending')}</p>
                <p className="text-xs text-muted">{fmt.dateTime(e.createdAt, locale)}{e.note ? ` · ${e.note.startsWith('source:') ? t(`src.${e.note.slice(7)}` as 'src.online') : e.note}` : ''}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <ConfirmDialog open={cancelOpen} onClose={() => setCancelOpen(false)} onConfirm={() => cancel.mutate()} title={t('cancelTitle')} confirmLabel={t('cancel')} danger loading={cancel.isPending}>
        <p className="mb-3">{t('cancelText')}</p>
        <Field label={t('cancelReason')}>{(p) => <Textarea {...p} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field>
      </ConfirmDialog>
      <Modal open={moveOpen} onClose={() => setMoveOpen(false)} wide title={t('moveTitle')} footer={<><Button variant="secondary" onClick={() => setMoveOpen(false)}>{t('close')}</Button><Button disabled={!slot} loading={move.isPending} onClick={() => move.mutate()}>{t('move')}</Button></>}>
        <SlotPicker queryKey={['move-slots', a.appointmentTypeId]} fetchSlots={(from, to) => api<Slot[]>('/slots', { query: { appointmentTypeId: a.appointmentTypeId, from, to } })} value={slot} onChange={setSlot} practitionerNames={names} />
        <Checkbox className="mt-4" label={t('notifyPatient')} checked={notify} onChange={(e) => setNotify(e.target.checked)} />
      </Modal>
    </>
  );
}

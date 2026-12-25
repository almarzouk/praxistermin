'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { AbsenceTracks } from '@/components/tracks';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Select, Table, Td, Textarea, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, berlinISO, fmt, today } from '@/lib/format';
import { drName, useAction, usePractitioners } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';

interface Absence {
  id: string;
  practitionerId: string;
  startsAt: string;
  endsAt: string;
  reason: 'urlaub' | 'krank' | 'fortbildung' | 'sonstiges';
  note: string | null;
  practitionerName: string;
}

const reasonTone = { urlaub: 'blue', krank: 'red', fortbildung: 'purple', sonstiges: 'gray' } as const;
const lastDay = (endsAt: string) => fmt.isoDate(new Date(new Date(endsAt).getTime() - 1));

function CreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('absences');
  const tc = useTranslations('common');
  const docs = usePractitioners();
  const [v, setV] = useState({ practitionerId: '', from: today(), to: today(), reason: 'urlaub', note: '' });
  const [affected, setAffected] = useState<number | null>(null);
  const save = useAction(
    () => api<{ affectedAppointments: number }>('/absences', { method: 'POST', body: { practitionerId: v.practitionerId, startsAt: berlinISO(v.from, '00:00'), endsAt: berlinISO(addDays(v.to, 1), '00:00'), reason: v.reason, note: v.note || undefined } }),
    { invalidate: [['absences'], ['calendar']], onSuccess: (r) => (r.affectedAppointments > 0 ? setAffected(r.affectedAppointments) : onClose()) },
  );
  return (
    <Modal open={open} onClose={onClose} title={t('add')} footer={affected !== null ? <Button onClick={onClose}>{tc('close')}</Button> : <><Button variant="secondary" onClick={onClose}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!v.practitionerId || v.to < v.from}>{tc('save')}</Button></>}>
      {affected !== null ? (
        <Alert tone="warning" title={t('affectedTitle')}>{t('affectedText', { n: affected })}</Alert>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('doctor')} required className="sm:col-span-2">{(p) => <Select {...p} value={v.practitionerId} onChange={(e) => setV({ ...v, practitionerId: e.target.value })}><option value="">–</option>{docs.data?.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}</Select>}</Field>
          <Field label={t('from')} required>{(p) => <Input {...p} type="date" value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} />}</Field>
          <Field label={t('to')} required error={v.to < v.from ? t('periodInvalid') : undefined}>{(p) => <Input {...p} type="date" value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} />}</Field>
          <Field label={t('reason')} className="sm:col-span-2">{(p) => <Select {...p} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })}>{(['urlaub', 'krank', 'fortbildung', 'sonstiges'] as const).map((r) => <option key={r} value={r}>{t(`r.${r}`)}</option>)}</Select>}</Field>
          <Field label={t('note')} hint={t('noteHint')} className="sm:col-span-2">{(p) => <Textarea {...p} value={v.note} maxLength={300} onChange={(e) => setV({ ...v, note: e.target.value })} />}</Field>
        </div>
      )}
    </Modal>
  );
}

function MoveDialog({ absence, onClose }: { absence: Absence; onClose: () => void }) {
  const t = useTranslations('absences');
  const tc = useTranslations('common');
  const locale = useLocale();
  const docs = usePractitioners();
  const days: string[] = [];
  for (let d = fmt.isoDate(absence.startsAt); d <= lastDay(absence.endsAt) && days.length < 31; d = addDays(d, 1)) days.push(d);
  const [v, setV] = useState({ date: days.find((d) => d >= today()) ?? days[0], toPractitionerId: '', toDate: '' });
  const move = useAction(
    () => api<{ moved: unknown[]; failed: unknown[] }>('/appointments/bulk-move', { method: 'POST', body: { fromPractitionerId: absence.practitionerId, date: v.date, toPractitionerId: v.toPractitionerId || undefined, toDate: v.toDate || undefined } }),
    { success: t('moveDone'), invalidate: [['calendar'], ['absences']] },
  );
  return (
    <Modal open onClose={onClose} title={t('moveTitle', { name: absence.practitionerName })} footer={<><Button variant="secondary" onClick={onClose}>{tc('close')}</Button><Button onClick={() => move.mutate()} loading={move.isPending} disabled={!v.toPractitionerId && !v.toDate}>{t('move')}</Button></>}>
      <p className="mb-4 text-sm text-muted">{t('moveLead')}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('day')}>{(p) => <Select {...p} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })}>{days.map((d) => <option key={d} value={d}>{fmt.dateShort(d, locale)}</option>)}</Select>}</Field>
        <Field label={t('toDoctor')}>{(p) => <Select {...p} value={v.toPractitionerId} onChange={(e) => setV({ ...v, toPractitionerId: e.target.value })}><option value="">{t('sameDoctor')}</option>{docs.data?.filter((d) => d.id !== absence.practitionerId).map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}</Select>}</Field>
        <Field label={t('toDate')} hint={t('toDateHint')} className="sm:col-span-2">{(p) => <Input {...p} type="date" min={today()} value={v.toDate} onChange={(e) => setV({ ...v, toDate: e.target.value })} />}</Field>
      </div>
      {move.data && (
        <div className="mt-4"><Alert tone={move.data.failed.length ? 'warning' : 'success'}>{t('moveResult', { moved: move.data.moved.length, failed: move.data.failed.length })}</Alert></div>
      )}
    </Modal>
  );
}

export default function AbsencesPage() {
  const t = useTranslations('absences');
  const locale = useLocale();
  const me = useMe();
  const docs = usePractitioners();
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState<Absence | null>(null);
  const q = useQuery({ queryKey: ['absences'], queryFn: () => api<Absence[]>('/absences', { query: { from: berlinISO(addDays(today(), -30), '00:00') } }) });
  const del = useAction((id: string) => api(`/absences/${id}`, { method: 'DELETE' }), { success: t('deleted'), invalidate: [['absences'], ['calendar']] });
  const writable = can.book(me.data?.role);
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} actions={writable && <Button onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden />{t('add')}</Button>} />
      {q.data && docs.data && <div className="mt-2 mb-9"><AbsenceTracks items={q.data} doctors={docs.data.filter((d) => d.isActive || q.data.some((a) => a.practitionerId === d.id))} /></div>}
      <Card>
        {q.isPending && <div className="p-4"><LoadingState /></div>}
        {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
        {q.data?.length === 0 && <EmptyState title={t('empty')} />}
        {!!q.data?.length && (
          <Table caption={t('title')}>
            <thead><tr><Th>{t('doctor')}</Th><Th>{t('period')}</Th><Th>{t('reason')}</Th>{writable && <Th className="text-right">{t('actions')}</Th>}</tr></thead>
            <tbody>
              {q.data.map((a) => (
                <tr key={a.id}>
                  <Td className="font-medium">{a.practitionerName}</Td>
                  <Td className="tabular">{fmt.date(a.startsAt, locale)} – {fmt.date(lastDay(a.endsAt), locale)}</Td>
                  <Td><Badge tone={reasonTone[a.reason]}>{t(`r.${a.reason}`)}</Badge>{a.note && <span className="block text-xs text-muted">{a.note}</span>}</Td>
                  {writable && (
                    <Td className="text-right whitespace-nowrap">
                      <Button size="sm" variant="ghost" onClick={() => setMoving(a)}><ArrowRightLeft className="size-4" aria-hidden />{t('move')}</Button>
                      <Button size="sm" variant="ghost" onClick={() => del.mutate(a.id)} aria-label={t('delete')}><Trash2 className="size-4" aria-hidden /></Button>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <CreateDialog key={String(open)} open={open} onClose={() => setOpen(false)} />
      {moving && <MoveDialog absence={moving} onClose={() => setMoving(null)} />}
    </>
  );
}

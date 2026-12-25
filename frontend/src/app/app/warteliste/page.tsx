'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { PatientPicker, type PickedPatient } from '@/components/patient-picker';
import { RoleGate } from '@/components/staff-shell';
import { PeriodStrip } from '@/components/tracks';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Select, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, fmt, today } from '@/lib/format';
import { drName, useAction, usePractitioners, useTypes } from '@/lib/hooks';

interface Entry {
  id: string;
  status: 'waiting' | 'offered' | 'booked' | 'expired' | 'cancelled';
  earliestDate: string;
  latestDate: string;
  createdAt: string;
  offerStartsAt: string | null;
  offerExpiresAt: string | null;
  patientId: string;
  patientName: string;
  typeName: string;
  practitionerId: string | null;
}

const tone = { waiting: 'blue', offered: 'amber', booked: 'green', expired: 'gray', cancelled: 'gray' } as const;

function AddDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('waitlist');
  const tc = useTranslations('common');
  const types = useTypes();
  const docs = usePractitioners();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [v, setV] = useState({ appointmentTypeId: '', practitionerId: '', earliestDate: today(), latestDate: addDays(today(), 14) });
  const save = useAction(() => api('/waitlist', { method: 'POST', body: { ...v, patientId: patient!.id, practitionerId: v.practitionerId || undefined } }), { invalidate: [['waitlist']], onSuccess: onClose });
  return (
    <Modal open={open} onClose={onClose} title={t('add')} footer={<><Button variant="secondary" onClick={onClose}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!patient || !v.appointmentTypeId}>{tc('save')}</Button></>}>
      <div className="space-y-4">
        <PatientPicker value={patient} onChange={setPatient} />
        <Field label={t('type')} required>{(p) => <Select {...p} value={v.appointmentTypeId} onChange={(e) => setV({ ...v, appointmentTypeId: e.target.value })}><option value="">–</option>{types.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
        <Field label={t('doctor')}>{(p) => <Select {...p} value={v.practitionerId} onChange={(e) => setV({ ...v, practitionerId: e.target.value })}><option value="">{t('anyDoctor')}</option>{docs.data?.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}</Select>}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('earliest')}>{(p) => <Input {...p} type="date" value={v.earliestDate} onChange={(e) => setV({ ...v, earliestDate: e.target.value })} />}</Field>
          <Field label={t('latest')}>{(p) => <Input {...p} type="date" value={v.latestDate} onChange={(e) => setV({ ...v, latestDate: e.target.value })} />}</Field>
        </div>
      </div>
    </Modal>
  );
}

function Waitlist() {
  const t = useTranslations('waitlist');
  const locale = useLocale();
  const docs = usePractitioners();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['waitlist'], queryFn: () => api<Entry[]>('/waitlist') });
  const remove = useAction((id: string) => api(`/waitlist/${id}`, { method: 'DELETE' }), { success: t('removed'), invalidate: [['waitlist']] });
  const names = Object.fromEntries((docs.data ?? []).map((d) => [d.id, drName(d)]));
  const first = (q.data ?? []).reduce((d, e) => (e.earliestDate < d ? e.earliestDate : d), today());
  const last = (q.data ?? []).reduce((d, e) => (e.latestDate > d ? e.latestDate : d), today());
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden />{t('add')}</Button>} />
      <Card>
        {q.isPending && <div className="p-4"><LoadingState /></div>}
        {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
        {q.data?.length === 0 && <EmptyState title={t('empty')} />}
        {!!q.data?.length && (
          <Table caption={t('title')}>
            <thead><tr><Th>{t('patient')}</Th><Th>{t('type')}</Th><Th className="hidden sm:table-cell">{t('period')}</Th><Th>{t('status')}</Th><Th className="text-right">{t('actions')}</Th></tr></thead>
            <tbody>
              {q.data.map((e) => (
                <tr key={e.id}>
                  <Td><Link href={`/app/patienten/${e.patientId}`} className="font-medium text-brand-700 hover:underline">{e.patientName}</Link><span className="block text-xs text-muted">{t('since', { date: fmt.date(e.createdAt, locale) })}</span></Td>
                  <Td>{e.typeName}<span className="block text-xs text-muted">{e.practitionerId ? names[e.practitionerId] : t('anyDoctor')}</span><span className="tabular mt-0.5 block text-xs sm:hidden">{fmt.dayMonth(e.earliestDate)} – {fmt.dayMonth(e.latestDate)}</span></Td>
                  <Td className="tabular hidden min-w-56 sm:table-cell">{fmt.date(e.earliestDate, locale)} – {fmt.date(e.latestDate, locale)}<PeriodStrip from={e.earliestDate} to={e.latestDate} first={first} last={last} quiet={e.status !== 'waiting' && e.status !== 'offered'} /></Td>
                  <Td>
                    <Badge tone={tone[e.status]}>{t(`st.${e.status}`)}</Badge>
                    {e.status === 'offered' && e.offerStartsAt && <span className="block text-xs text-muted">{t('offer', { date: fmt.dateTime(e.offerStartsAt, locale) })}</span>}
                  </Td>
                  <Td className="text-right">
                    {(e.status === 'waiting' || e.status === 'offered') && (
                      <Button size="sm" variant="ghost" onClick={() => remove.mutate(e.id)} aria-label={t('remove')}><Trash2 className="size-4" aria-hidden /></Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <AddDialog key={String(open)} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin', 'mfa']}><Waitlist /></RoleGate>;
}

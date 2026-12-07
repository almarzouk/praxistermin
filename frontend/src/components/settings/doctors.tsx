'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { drName, useAction, useLocations, usePractitioners } from '@/lib/hooks';
import type { Practitioner } from '@/lib/types';
import { Badge, Button, Card, CardHeader, Checkbox, Field, Input, LoadingState, Modal, Select } from '../ui';

interface Window { weekday: number; startTime: string; endTime: string; locationId: string }

function HoursDialog({ doctor, onClose }: { doctor: Practitioner; onClose: () => void }) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const tr = useTranslations('reports');
  const locations = useLocations();
  const q = useQuery({ queryKey: ['practitioner', doctor.id], queryFn: () => api<Practitioner & { workingHours: Window[] }>(`/practitioners/${doctor.id}`) });
  const [rows, setRows] = useState<Window[] | null>(null);
  const list = rows ?? q.data?.workingHours.map(({ weekday, startTime, endTime, locationId }) => ({ weekday, startTime, endTime, locationId })) ?? [];
  const save = useAction(() => api(`/practitioners/${doctor.id}/working-hours`, { method: 'PUT', body: { windows: list } }), { invalidate: [['practitioner', doctor.id]], onSuccess: onClose });
  const update = (i: number, patch: Partial<Window>) => setRows(list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <Modal open onClose={onClose} wide title={t('hoursTitle', { name: drName(doctor) })} footer={<><Button variant="secondary" onClick={onClose}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending}>{tc('save')}</Button></>}>
      {q.isPending ? <LoadingState rows={3} /> : (
        <div className="space-y-2">
          {[...list].map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_6.5rem_6.5rem_1fr_auto] items-end gap-2">
              <Field label={i === 0 ? t('weekday') : <span className="sr-only">{t('weekday')}</span>}>{(p) => <Select {...p} value={r.weekday} onChange={(e) => update(i, { weekday: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{tr(`wd.${d}` as 'wd.1')}</option>)}</Select>}</Field>
              <Field label={i === 0 ? t('from') : <span className="sr-only">{t('from')}</span>}>{(p) => <Input {...p} type="time" step={300} value={r.startTime} onChange={(e) => update(i, { startTime: e.target.value })} />}</Field>
              <Field label={i === 0 ? t('to') : <span className="sr-only">{t('to')}</span>}>{(p) => <Input {...p} type="time" step={300} value={r.endTime} onChange={(e) => update(i, { endTime: e.target.value })} />}</Field>
              <Field label={i === 0 ? t('location') : <span className="sr-only">{t('location')}</span>}>{(p) => <Select {...p} value={r.locationId} onChange={(e) => update(i, { locationId: e.target.value })}>{locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
              <Button variant="ghost" size="sm" className="mb-1" onClick={() => setRows(list.filter((_, j) => j !== i))} aria-label={t('removeWindow')}><Trash2 className="size-4" aria-hidden /></Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setRows([...list, { weekday: 1, startTime: '08:00', endTime: '12:00', locationId: doctor.locationId }])}><Plus className="size-4" aria-hidden />{t('addWindow')}</Button>
        </div>
      )}
    </Modal>
  );
}

export function DoctorsSettings() {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const q = usePractitioners();
  const locations = useLocations();
  const [hours, setHours] = useState<Practitioner | null>(null);
  const [edit, setEdit] = useState<Partial<Practitioner> | null>(null);
  const save = useAction(
    () => {
      const body = { locationId: edit!.locationId, title: edit!.title, firstName: edit!.firstName, lastName: edit!.lastName, specialty: edit!.specialty, color: edit!.color, acceptsOnline: edit!.acceptsOnline, isActive: edit!.isActive };
      return edit!.id ? api(`/practitioners/${edit!.id}`, { method: 'PATCH', body }) : api('/practitioners', { method: 'POST', body });
    },
    { invalidate: [['practitioners']], onSuccess: () => setEdit(null) },
  );
  return (
    <Card>
      <CardHeader title={t('doctors')} description={t('doctorsLead')} action={<Button size="sm" onClick={() => setEdit({ title: 'Dr. med.', firstName: '', lastName: '', specialty: '', color: '#0f766c', acceptsOnline: true, isActive: true, locationId: locations.data?.[0]?.id })}>{t('add')}</Button>} />
      {q.isPending ? <div className="p-4"><LoadingState /></div> : (
        <ul className="divide-y divide-line">
          {q.data?.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="size-3 rounded-full" style={{ background: d.color }} aria-hidden />
                <div><p className="font-medium">{drName(d)}</p><p className="text-sm text-muted">{d.specialty}</p></div>
                {!d.acceptsOnline && <Badge tone="amber">{t('noOnline')}</Badge>}
                {!d.isActive && <Badge>{t('inactive')}</Badge>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setHours(d)}>{t('workingHours')}</Button>
                <Button size="sm" variant="secondary" onClick={() => setEdit(d)}>{t('edit')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {hours && <HoursDialog doctor={hours} onClose={() => setHours(null)} />}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('editDoctor') : t('newDoctor')} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending}>{tc('save')}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('titleField')}>{(p) => <Input {...p} value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />}</Field>
            <Field label={t('location')}>{(p) => <Select {...p} value={edit.locationId} onChange={(e) => setEdit({ ...edit, locationId: e.target.value })}>{locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
            <Field label={t('firstName')}>{(p) => <Input {...p} value={edit.firstName ?? ''} onChange={(e) => setEdit({ ...edit, firstName: e.target.value })} />}</Field>
            <Field label={t('lastName')}>{(p) => <Input {...p} value={edit.lastName ?? ''} onChange={(e) => setEdit({ ...edit, lastName: e.target.value })} />}</Field>
            <Field label={t('specialty')} className="sm:col-span-2">{(p) => <Input {...p} value={edit.specialty ?? ''} onChange={(e) => setEdit({ ...edit, specialty: e.target.value })} />}</Field>
            <Field label={t('color')}>{(p) => <Input {...p} type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} className="h-10 w-20 p-1" />}</Field>
            <div className="space-y-2 self-end">
              <Checkbox label={t('acceptsOnline')} checked={!!edit.acceptsOnline} onChange={(e) => setEdit({ ...edit, acceptsOnline: e.target.checked })} />
              <Checkbox label={t('active')} checked={!!edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

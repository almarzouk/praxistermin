'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAction, useLocations } from '@/lib/hooks';
import { Button, Card, CardHeader, Checkbox, ErrorState, Field, Input, LoadingState, Modal, Select } from '../ui';

interface Practice { name: string; specialty: string; street: string; zip: string; city: string; phone: string | null; email: string | null; slotStepMinutes: number; bookingEnabled: boolean; state: string }

export function GeneralSettings() {
  const t = useTranslations('settings');
  const q = useQuery({ queryKey: ['practice'], queryFn: () => api<Practice>('/practice') });
  const [v, setV] = useState<Practice | null>(null);
  const save = useAction(() => api('/practice', { method: 'PATCH', body: { name: v!.name, specialty: v!.specialty, street: v!.street, zip: v!.zip, city: v!.city, phone: v!.phone ?? undefined, email: v!.email ?? undefined, slotStepMinutes: v!.slotStepMinutes, bookingEnabled: v!.bookingEnabled } }), { invalidate: [['practice'], ['me']] });
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState error={q.error} />;
  const d = v ?? q.data;
  const set = (patch: Partial<Practice>) => setV({ ...d, ...patch });
  return (
    <Card>
      <CardHeader title={t('general')} description={t('generalLead')} />
      <form className="grid gap-4 px-6 pt-1 pb-6 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t('practiceName')}>{(p) => <Input {...p} value={d.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <Field label={t('specialty')}>{(p) => <Input {...p} value={d.specialty} onChange={(e) => set({ specialty: e.target.value })} />}</Field>
        <Field label={t('street')}>{(p) => <Input {...p} value={d.street} onChange={(e) => set({ street: e.target.value })} />}</Field>
        <div className="grid grid-cols-[7rem_1fr] gap-3">
          <Field label={t('zip')}>{(p) => <Input {...p} value={d.zip} inputMode="numeric" maxLength={5} onChange={(e) => set({ zip: e.target.value })} />}</Field>
          <Field label={t('city')}>{(p) => <Input {...p} value={d.city} onChange={(e) => set({ city: e.target.value })} />}</Field>
        </div>
        <Field label={t('phone')}>{(p) => <Input {...p} value={d.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} />}</Field>
        <Field label={t('email')}>{(p) => <Input {...p} type="email" value={d.email ?? ''} onChange={(e) => set({ email: e.target.value })} />}</Field>
        <Field label={t('slotStep')} hint={t('slotStepHint')}>{(p) => <Select {...p} value={d.slotStepMinutes} onChange={(e) => set({ slotStepMinutes: Number(e.target.value) })}>{[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} min</option>)}</Select>}</Field>
        <div className="self-end pb-2"><Checkbox label={t('bookingEnabled')} description={t('bookingEnabledHint')} checked={d.bookingEnabled} onChange={(e) => set({ bookingEnabled: e.target.checked })} /></div>
        <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={save.isPending} disabled={!v}>{t('save')}</Button></div>
      </form>
    </Card>
  );
}

export function LocationsSettings() {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const q = useLocations();
  const [edit, setEdit] = useState<{ id?: string; name: string; street: string; zip: string; city: string; phone: string } | null>(null);
  const save = useAction(() => api(edit!.id ? `/locations/${edit!.id}` : '/locations', { method: edit!.id ? 'PUT' : 'POST', body: { name: edit!.name, street: edit!.street, zip: edit!.zip, city: edit!.city, phone: edit!.phone || undefined } }), { invalidate: [['locations']], onSuccess: () => setEdit(null) });
  return (
    <Card>
      <CardHeader title={t('locations')} action={<Button size="sm" onClick={() => setEdit({ name: '', street: '', zip: '', city: '', phone: '' })}>{t('add')}</Button>} />
      {q.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : (
        <ul className="divide-y divide-line">
          {q.data?.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-6 py-3">
              <div><p className="font-medium">{l.name}{l.isMain && <span className="ml-2 text-xs text-muted">({t('main')})</span>}</p><p className="text-sm text-muted">{l.street}, {l.zip} {l.city}{l.phone && ` · ${l.phone}`}</p></div>
              <Button size="sm" variant="secondary" onClick={() => setEdit({ id: l.id, name: l.name, street: l.street, zip: l.zip, city: l.city, phone: l.phone ?? '' })}>{t('edit')}</Button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('editLocation') : t('newLocation')} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending}>{tc('save')}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locationName')} className="sm:col-span-2">{(p) => <Input {...p} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field>
            <Field label={t('street')} className="sm:col-span-2">{(p) => <Input {...p} value={edit.street} onChange={(e) => setEdit({ ...edit, street: e.target.value })} />}</Field>
            <Field label={t('zip')}>{(p) => <Input {...p} value={edit.zip} maxLength={5} onChange={(e) => setEdit({ ...edit, zip: e.target.value })} />}</Field>
            <Field label={t('city')}>{(p) => <Input {...p} value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />}</Field>
            <Field label={t('phone')} className="sm:col-span-2">{(p) => <Input {...p} value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />}</Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { drName, useAction, usePractitioners, useTypes } from '@/lib/hooks';
import type { AppointmentType } from '@/lib/types';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, Field, Input, LoadingState, Modal, Select, Tabs, Textarea } from '../ui';

const CATEGORIES = ['akut', 'vorsorge', 'kontrolle', 'impfung', 'erstgespraech', 'eingriff', 'sprechstunde'];
const ROOM_KINDS = ['', 'behandlung', 'labor', 'eingriff', 'gespraech', 'diagnostik'];
const DEVICE_KINDS = ['', 'ekg', 'ultraschall', 'roentgen', 'lungenfunktion', 'labor'];

type Base = Pick<AppointmentType, 'code' | 'name' | 'nameEn' | 'description' | 'category' | 'durationMinutes' | 'color' | 'roomKind' | 'deviceKind' | 'insuranceTypes' | 'recallMonths' | 'isActive'>;
const DEFAULT_RULE = { onlineBookable: true, allowNewPatients: true, allowExistingPatients: true, minLeadMinutes: 60, maxDaysAhead: 60, cancelDeadlineHours: 24, bufferMinutes: 0 };

function TypeDialog({ type, onClose }: { type: AppointmentType | null; onClose: () => void }) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const ti = useTranslations('public.insurance');
  const tr = useTranslations('reports');
  const docs = usePractitioners();
  const [tab, setTab] = useState<'base' | 'rule' | 'doctors' | 'quotas'>('base');
  const [b, setB] = useState<Base>(type ?? { code: '', name: '', nameEn: '', description: '', category: 'sprechstunde', durationMinutes: 15, color: '#0f766c', roomKind: null, deviceKind: null, insuranceTypes: ['gkv', 'pkv', 'selbst'], recallMonths: null, isActive: true });
  const [rule, setRule] = useState(type?.rule ?? DEFAULT_RULE);
  const [docIds, setDocIds] = useState<string[]>(type?.practitionerIds ?? []);
  const [quota, setQuota] = useState({ weekday: '', maxPerDay: 10 });
  const inv = [['appointment-types']];
  const saveBase = useAction(
    () => (type ? api(`/appointment-types/${type.id}`, { method: 'PATCH', body: b }) : api<{ id: string }>('/appointment-types', { method: 'POST', body: b })),
    { invalidate: inv, onSuccess: () => { if (!type) onClose(); } },
  );
  const saveRule = useAction(() => api(`/appointment-types/${type!.id}/booking-rule`, { method: 'PUT', body: rule }), { invalidate: inv });
  const saveDocs = useAction(() => api(`/appointment-types/${type!.id}/practitioners`, { method: 'PUT', body: { practitionerIds: docIds } }), { invalidate: inv });
  const addQuota = useAction(() => api(`/appointment-types/${type!.id}/quotas`, { method: 'POST', body: { weekday: quota.weekday ? Number(quota.weekday) : null, maxPerDay: quota.maxPerDay } }), { invalidate: inv });
  const delQuota = useAction((id: string) => api(`/daily-quotas/${id}`, { method: 'DELETE' }), { invalidate: inv });
  const num = (v: string) => Number(v);

  const footer = tab === 'base' ? <Button onClick={() => saveBase.mutate()} loading={saveBase.isPending}>{tc('save')}</Button>
    : tab === 'rule' ? <Button onClick={() => saveRule.mutate()} loading={saveRule.isPending}>{tc('save')}</Button>
      : tab === 'doctors' ? <Button onClick={() => saveDocs.mutate()} loading={saveDocs.isPending}>{tc('save')}</Button> : null;

  return (
    <Modal open onClose={onClose} wide title={type ? type.name : t('newType')} footer={<><Button variant="secondary" onClick={onClose}>{tc('close')}</Button>{footer}</>}>
      {type && (
        <div className="mb-4">
          <Tabs label={t('types')} value={tab} onChange={setTab} items={[{ value: 'base', label: t('tabBase') }, { value: 'rule', label: t('tabRule') }, { value: 'doctors', label: t('tabDoctors') }, { value: 'quotas', label: t('tabQuotas') }]} />
        </div>
      )}
      {tab === 'base' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('code')} hint={t('codeHint')}>{(p) => <Input {...p} value={b.code} maxLength={16} onChange={(e) => setB({ ...b, code: e.target.value.toUpperCase() })} />}</Field>
          <Field label={t('category')}>{(p) => <Select {...p} value={b.category} onChange={(e) => setB({ ...b, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}` as 'cat.akut')}</option>)}</Select>}</Field>
          <Field label={t('nameDe')}>{(p) => <Input {...p} value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />}</Field>
          <Field label={t('nameEn')}>{(p) => <Input {...p} value={b.nameEn} onChange={(e) => setB({ ...b, nameEn: e.target.value })} />}</Field>
          <Field label={t('description')} className="sm:col-span-2">{(p) => <Textarea {...p} value={b.description} maxLength={400} onChange={(e) => setB({ ...b, description: e.target.value })} />}</Field>
          <Field label={t('duration')}>{(p) => <Input {...p} type="number" min={5} max={240} step={5} value={b.durationMinutes} onChange={(e) => setB({ ...b, durationMinutes: num(e.target.value) })} />}</Field>
          <Field label={t('recallMonths')} hint={t('recallMonthsHint')}>{(p) => <Input {...p} type="number" min={1} max={60} value={b.recallMonths ?? ''} onChange={(e) => setB({ ...b, recallMonths: e.target.value ? num(e.target.value) : null })} />}</Field>
          <Field label={t('roomKind')}>{(p) => <Select {...p} value={b.roomKind ?? ''} onChange={(e) => setB({ ...b, roomKind: e.target.value || null })}>{ROOM_KINDS.map((k) => <option key={k} value={k}>{k ? t(`kind.${k}` as 'kind.ekg') : t('none')}</option>)}</Select>}</Field>
          <Field label={t('deviceKind')}>{(p) => <Select {...p} value={b.deviceKind ?? ''} onChange={(e) => setB({ ...b, deviceKind: e.target.value || null })}>{DEVICE_KINDS.map((k) => <option key={k} value={k}>{k ? t(`kind.${k}` as 'kind.ekg') : t('none')}</option>)}</Select>}</Field>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-sm font-medium">{t('insurances')}</legend>
            <div className="flex flex-wrap gap-4">
              {(['gkv', 'pkv', 'selbst'] as const).map((i) => (
                <Checkbox key={i} label={ti(i)} checked={b.insuranceTypes.includes(i)} onChange={(e) => setB({ ...b, insuranceTypes: e.target.checked ? [...b.insuranceTypes, i] : b.insuranceTypes.filter((x) => x !== i) })} />
              ))}
            </div>
          </fieldset>
          <Field label={t('color')}>{(p) => <Input {...p} type="color" value={b.color} onChange={(e) => setB({ ...b, color: e.target.value })} className="h-10 w-20 p-1" />}</Field>
          <div className="self-end pb-2"><Checkbox label={t('active')} checked={b.isActive} onChange={(e) => setB({ ...b, isActive: e.target.checked })} /></div>
        </div>
      )}
      {tab === 'rule' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 sm:col-span-2">
            <Checkbox label={t('onlineBookable')} checked={rule.onlineBookable} onChange={(e) => setRule({ ...rule, onlineBookable: e.target.checked })} />
            <Checkbox label={t('allowNew')} checked={rule.allowNewPatients} onChange={(e) => setRule({ ...rule, allowNewPatients: e.target.checked })} />
            <Checkbox label={t('allowExisting')} checked={rule.allowExistingPatients} onChange={(e) => setRule({ ...rule, allowExistingPatients: e.target.checked })} />
          </div>
          <Field label={t('minLead')} hint={t('minLeadHint')}>{(p) => <Input {...p} type="number" min={0} value={rule.minLeadMinutes} onChange={(e) => setRule({ ...rule, minLeadMinutes: num(e.target.value) })} />}</Field>
          <Field label={t('maxDays')}>{(p) => <Input {...p} type="number" min={1} max={365} value={rule.maxDaysAhead} onChange={(e) => setRule({ ...rule, maxDaysAhead: num(e.target.value) })} />}</Field>
          <Field label={t('cancelDeadline')}>{(p) => <Input {...p} type="number" min={0} max={168} value={rule.cancelDeadlineHours} onChange={(e) => setRule({ ...rule, cancelDeadlineHours: num(e.target.value) })} />}</Field>
          <Field label={t('buffer')}>{(p) => <Input {...p} type="number" min={0} max={60} value={rule.bufferMinutes} onChange={(e) => setRule({ ...rule, bufferMinutes: num(e.target.value) })} />}</Field>
        </div>
      )}
      {tab === 'doctors' && (
        <div className="space-y-3">
          <p className="text-sm text-muted">{t('doctorsForType')}</p>
          {docs.data?.map((d) => <Checkbox key={d.id} label={drName(d)} description={d.specialty} checked={docIds.includes(d.id)} onChange={(e) => setDocIds(e.target.checked ? [...docIds, d.id] : docIds.filter((x) => x !== d.id))} />)}
        </div>
      )}
      {tab === 'quotas' && type && (
        <div>
          <p className="mb-3 text-sm text-muted">{t('quotasLead')}</p>
          <ul className="mb-4 divide-y divide-line rounded-lg border border-line">
            {type.quotas.length === 0 && <li className="px-4 py-3 text-sm text-muted">{t('noQuotas')}</li>}
            {type.quotas.map((q) => (
              <li key={q.id} className="flex items-center justify-between px-4 py-2 text-sm">
                <span>{q.weekday ? tr(`wd.${q.weekday}` as 'wd.1') : t('everyDay')}: <strong>{q.maxPerDay}</strong> {t('perDay')}</span>
                <Button size="sm" variant="ghost" onClick={() => delQuota.mutate(q.id)} aria-label={t('delete')}><Trash2 className="size-4" aria-hidden /></Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('weekday')}>{(p) => <Select {...p} value={quota.weekday} onChange={(e) => setQuota({ ...quota, weekday: e.target.value })} className="w-40"><option value="">{t('everyDay')}</option>{[1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{tr(`wd.${d}` as 'wd.1')}</option>)}</Select>}</Field>
            <Field label={t('maxPerDay')}>{(p) => <Input {...p} type="number" min={0} max={200} value={quota.maxPerDay} onChange={(e) => setQuota({ ...quota, maxPerDay: num(e.target.value) })} className="w-28" />}</Field>
            <Button onClick={() => addQuota.mutate()} loading={addQuota.isPending}>{t('addQuota')}</Button>
          </div>
          <div className="mt-4"><Alert tone="info">{t('quotaNote')}</Alert></div>
        </div>
      )}
    </Modal>
  );
}

export function TypesSettings() {
  const t = useTranslations('settings');
  const q = useTypes();
  const [edit, setEdit] = useState<AppointmentType | 'new' | null>(null);
  const current = edit && edit !== 'new' ? q.data?.find((x) => x.id === edit.id) ?? edit : null;
  return (
    <Card>
      <CardHeader title={t('types')} description={t('typesLead')} action={<Button size="sm" onClick={() => setEdit('new')}>{t('add')}</Button>} />
      {q.isPending ? <div className="p-4"><LoadingState /></div> : (
        <ul className="divide-y divide-line">
          {q.data?.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="h-8 w-1 rounded-full" style={{ background: x.color }} aria-hidden />
                <div className="min-w-0">
                  <p className="font-medium">{x.name} <span className="text-xs text-muted">{x.code}</span></p>
                  <p className="text-sm text-muted">{x.durationMinutes} min · {t(`cat.${x.category}` as 'cat.akut')} · {t('nDoctors', { n: x.practitionerIds.length })}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {x.rule?.onlineBookable ? <Badge tone="green">{t('online')}</Badge> : <Badge>{t('offlineOnly')}</Badge>}
                {!x.isActive && <Badge>{t('inactive')}</Badge>}
                <Button size="sm" variant="secondary" onClick={() => setEdit(x)}>{t('edit')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <TypeDialog type={edit === 'new' ? null : current} onClose={() => setEdit(null)} />}
    </Card>
  );
}

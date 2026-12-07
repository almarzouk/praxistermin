'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import { useAction, useLocations, useRooms } from '@/lib/hooks';
import { Badge, Button, Card, CardHeader, Field, Input, LoadingState, Modal, Select } from '../ui';

const ROOM_KINDS = ['behandlung', 'labor', 'eingriff', 'gespraech', 'diagnostik'];
const DEVICE_KINDS = ['ekg', 'ultraschall', 'roentgen', 'lungenfunktion', 'labor'];

function ResourceList({ kind }: { kind: 'rooms' | 'devices' }) {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const locations = useLocations();
  const rooms = useRooms();
  const devices = useQuery({ queryKey: ['devices'], queryFn: () => api<{ id: string; name: string; kind: string; locationId: string; isActive: boolean }[]>('/devices'), enabled: kind === 'devices' });
  const q = kind === 'rooms' ? rooms : devices;
  const kinds = kind === 'rooms' ? ROOM_KINDS : DEVICE_KINDS;
  const [edit, setEdit] = useState<{ id?: string; name: string; kind: string; locationId: string; isActive: boolean } | null>(null);
  const save = useAction(() => api(edit!.id ? `/${kind}/${edit!.id}` : `/${kind}`, { method: edit!.id ? 'PATCH' : 'POST', body: { name: edit!.name, kind: edit!.kind, locationId: edit!.locationId, isActive: edit!.isActive } }), { invalidate: [[kind]], onSuccess: () => setEdit(null) });
  const locName = (id: string) => locations.data?.find((l) => l.id === id)?.name;
  return (
    <Card>
      <CardHeader title={t(kind)} description={t(`${kind}Lead`)} action={<Button size="sm" onClick={() => setEdit({ name: '', kind: kinds[0], locationId: locations.data?.[0]?.id ?? '', isActive: true })}>{t('add')}</Button>} />
      {q.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : (
        <ul className="divide-y divide-line">
          {q.data?.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div><p className="font-medium">{r.name} {!r.isActive && <Badge>{t('inactive')}</Badge>}</p><p className="text-sm text-muted">{t(`kind.${r.kind}` as 'kind.ekg')} · {locName(r.locationId)}</p></div>
              <Button size="sm" variant="secondary" onClick={() => setEdit({ ...r })}>{t('edit')}</Button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={t(kind)} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!edit?.name}>{tc('save')}</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('resourceName')} className="sm:col-span-2">{(p) => <Input {...p} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field>
            <Field label={t('resourceKind')}>{(p) => <Select {...p} value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value })}>{kinds.map((k) => <option key={k} value={k}>{t(`kind.${k}` as 'kind.ekg')}</option>)}</Select>}</Field>
            <Field label={t('location')}>{(p) => <Select {...p} value={edit.locationId} onChange={(e) => setEdit({ ...edit, locationId: e.target.value })}>{locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-brand-600" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} />{t('active')}</label>
          </div>
        )}
      </Modal>
    </Card>
  );
}

export function ResourcesSettings() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ResourceList kind="rooms" />
      <ResourceList kind="devices" />
    </div>
  );
}

export function HolidaysSettings() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useQuery({ queryKey: ['holidays', year], queryFn: () => api<{ date: string; name: string }[]>('/holidays', { query: { year } }) });
  return (
    <Card>
      <CardHeader title={t('holidays')} description={t('holidaysLead')} action={<Select aria-label={t('year')} value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-8 w-28">{[year - 1, year, year + 1].map((y) => <option key={y}>{y}</option>)}</Select>} />
      {q.isPending ? <div className="p-4"><LoadingState rows={3} /></div> : (
        <ul className="grid gap-x-6 p-5 sm:grid-cols-2">
          {q.data?.map((h) => <li key={h.date} className="flex justify-between border-b border-line py-2 text-sm"><span>{h.name}</span><span className="tabular text-muted">{fmt.dateShort(h.date, locale)}</span></li>)}
        </ul>
      )}
    </Card>
  );
}

function Qr({ url }: { url: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 160 }).then(setSrc).catch(() => setSrc(''));
  }, [url]);
  // A data URL needs no image optimisation.
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" width={120} height={120} className="rounded border border-line" /> : null;
}

export function DisplaysSettings() {
  const t = useTranslations('settings');
  const tc = useTranslations('common');
  const locations = useLocations();
  const q = useQuery({ queryKey: ['display-screens'], queryFn: () => api<{ id: string; name: string; publicKey: string; locationId: string }[]>('/display-screens') });
  const [v, setV] = useState<{ name: string; locationId: string } | null>(null);
  const create = useAction(() => api('/display-screens', { method: 'POST', body: v }), { invalidate: [['display-screens']], onSuccess: () => setV(null) });
  const del = useAction((id: string) => api(`/display-screens/${id}`, { method: 'DELETE' }), { invalidate: [['display-screens']] });
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return (
    <Card>
      <CardHeader title={t('displays')} description={t('displaysLead')} action={<Button size="sm" onClick={() => setV({ name: '', locationId: locations.data?.[0]?.id ?? '' })}>{t('add')}</Button>} />
      {q.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : (
        <ul className="divide-y divide-line">
          {q.data?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <Qr url={`${origin}/anzeige/${s.publicKey}`} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-muted">{locations.data?.find((l) => l.id === s.locationId)?.name}</p>
                <a href={`/anzeige/${s.publicKey}`} target="_blank" className="mt-1 inline-flex items-center gap-1 text-sm break-all text-brand-700 hover:underline">{`/anzeige/${s.publicKey}`}<ExternalLink className="size-3.5" aria-hidden /></a>
              </div>
              <Button size="sm" variant="ghost" onClick={() => del.mutate(s.id)} aria-label={t('delete')}><Trash2 className="size-4" aria-hidden /></Button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!v} onClose={() => setV(null)} title={t('newDisplay')} footer={<><Button variant="secondary" onClick={() => setV(null)}>{tc('cancel')}</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={(v?.name.length ?? 0) < 2}>{tc('save')}</Button></>}>
        {v && (
          <div className="grid gap-4">
            <Field label={t('resourceName')}>{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
            <Field label={t('location')}>{(p) => <Select {...p} value={v.locationId} onChange={(e) => setV({ ...v, locationId: e.target.value })}>{locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Suspense, useMemo, useState } from 'react';
import { PatientPicker, type PickedPatient } from '@/components/patient-picker';
import { SlotPicker } from '@/components/slot-picker';
import { RoleGate } from '@/components/staff-shell';
import { Alert, Button, Card, Checkbox, Field, Input, LinkButton, LoadingState, PageHeader, Select, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt, today } from '@/lib/format';
import { drName, useAction, usePractitioners, useTypes } from '@/lib/hooks';
import type { Slot } from '@/lib/types';

function NewAppointment() {
  const t = useTranslations('newAppointment');
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const types = useTypes();
  const docs = usePractitioners();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [typeId, setTypeId] = useState('');
  const [doctor, setDoctor] = useState('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [source, setSource] = useState<'phone' | 'walk_in'>('phone');
  const [note, setNote] = useState('');
  const [series, setSeries] = useState(false);
  const [count, setCount] = useState(6);
  const [interval, setIntervalDays] = useState(7);
  const [title, setTitle] = useState('');

  const type = types.data?.find((x) => x.id === typeId);
  const names = useMemo(() => Object.fromEntries((docs.data ?? []).map((d) => [d.id, drName(d)])), [docs.data]);
  const insuranceMismatch = type && patient && !type.insuranceTypes.includes(patient.insuranceType as 'gkv');

  const create = useAction(
    () =>
      series
        ? api<{ id: string; appointments: { id: string }[] }>('/appointment-series', { method: 'POST', body: { appointmentTypeId: typeId, practitionerId: slot!.practitionerId, patientId: patient!.id, firstStart: slot!.start, count, intervalDays: interval, title: title || type!.name } })
        : api<{ id: string }>('/appointments', { method: 'POST', body: { appointmentTypeId: typeId, practitionerId: slot!.practitionerId, patientId: patient!.id, start: slot!.start, source, orgNote: note || undefined } }),
    {
      success: series ? t('seriesCreated') : t('created'),
      invalidate: [['calendar'], ['dashboard']],
      onSuccess: (r) => router.push(series ? '/app/kalender' : `/app/termine/${(r as { id: string }).id}`),
    },
  );

  if (types.isPending || docs.isPending) return <LoadingState />;
  const ready = patient && type && slot && !insuranceMismatch;

  return (
    <>
      <PageHeader title={t('title')} back={{ href: '/app/kalender', label: t('back') }} />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <PatientPicker value={patient} onChange={setPatient} />
            {!patient && <p className="text-sm text-muted">{t('newPatientHint')} <LinkButton href="/app/patienten/neu" variant="ghost" size="sm">{t('newPatient')}</LinkButton></p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('type')} required>
                {(p) => (
                  <Select {...p} value={typeId} onChange={(e) => { setTypeId(e.target.value); setSlot(null); }}>
                    <option value="">{t('choose')}</option>
                    {types.data?.filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{locale === 'en' ? x.nameEn : x.name} ({x.durationMinutes} min)</option>)}
                  </Select>
                )}
              </Field>
              <Field label={t('doctor')}>
                {(p) => (
                  <Select {...p} value={doctor} onChange={(e) => { setDoctor(e.target.value); setSlot(null); }}>
                    <option value="">{t('anyDoctor')}</option>
                    {docs.data?.filter((d) => !type || type.practitionerIds.includes(d.id)).map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            {insuranceMismatch && <Alert tone="warning">{t('insuranceMismatch')}</Alert>}
          </Card>
          {type && (
            <Card className="p-6">
              <h2 className="mb-5 text-lg font-bold tracking-tight">{t('slot')}</h2>
              <SlotPicker
                queryKey={['staff-slots', typeId, doctor]}
                fetchSlots={(from, to) => api<Slot[]>('/slots', { query: { appointmentTypeId: typeId, from, to, practitionerId: doctor || undefined } })}
                value={slot}
                onChange={setSlot}
                practitionerNames={names}
                minDate={params.get('date') && params.get('date')! >= today() ? params.get('date')! : undefined}
              />
            </Card>
          )}
        </div>
        <Card className="h-fit space-y-4 p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold tracking-tight">{t('summary')}</h2>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-muted">{t('patient')}</dt><dd className="text-[1.0625rem] leading-snug font-semibold">{patient?.name ?? '–'}</dd></div>
            <div><dt className="text-muted">{t('type')}</dt><dd className="text-[1.0625rem] leading-snug font-semibold">{type ? (locale === 'en' ? type.nameEn : type.name) : '–'}</dd></div>
            <div><dt className="text-muted">{t('when')}</dt><dd className="text-[1.0625rem] leading-snug font-semibold">{slot ? `${fmt.dateShort(slot.start, locale)}, ${fmt.time(slot.start)} · ${names[slot.practitionerId]}` : '–'}</dd></div>
          </dl>
          <Field label={t('source')}>
            {(p) => (
              <Select {...p} value={source} onChange={(e) => setSource(e.target.value as 'phone')} disabled={series}>
                <option value="phone">{t('phone')}</option>
                <option value="walk_in">{t('walkIn')}</option>
              </Select>
            )}
          </Field>
          <Field label={t('note')} hint={t('noteHint')}>{(p) => <Textarea {...p} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} disabled={series} />}</Field>
          <Checkbox label={t('series')} description={t('seriesHint')} checked={series} onChange={(e) => setSeries(e.target.checked)} />
          {series && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('count')}>{(p) => <Input {...p} type="number" min={2} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />}</Field>
              <Field label={t('interval')}>{(p) => <Input {...p} type="number" min={1} max={90} value={interval} onChange={(e) => setIntervalDays(Number(e.target.value))} />}</Field>
              <Field label={t('seriesTitle')} className="col-span-2">{(p) => <Input {...p} value={title} placeholder={type?.name} onChange={(e) => setTitle(e.target.value)} />}</Field>
            </div>
          )}
          <Button size="lg" className="w-full" disabled={!ready} loading={create.isPending} onClick={() => create.mutate()}>
            {series ? t('createSeries', { n: count }) : t('create')}
          </Button>
        </Card>
      </div>
    </>
  );
}

export default function Page() {
  return (
    <RoleGate roles={['admin', 'mfa']}>
      <Suspense>
        <NewAppointment />
      </Suspense>
    </RoleGate>
  );
}

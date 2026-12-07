'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DemoMailbox } from '@/components/demo-mailbox';
import { SlotPicker } from '@/components/slot-picker';
import { Alert, Button, Card, Checkbox, cx, ErrorState, Field, Input, LoadingState, Select, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt, today } from '@/lib/format';
import { doctorName, usePublicPractice, type PublicInfo } from '@/lib/public';
import type { components } from '@/lib/api-schema';
import type { DemoMessage, Insurance, Slot } from '@/lib/types';

type BookingBody = components['schemas']['PublicBookingDto'];

const patientSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => v < today() && v > '1900-01-01'),
  email: z.string().trim().email().max(200),
  mobile: z.string().trim().regex(/^\+?[0-9 ()/-]{6,25}$/).or(z.literal('')).optional(),
  reminderEmail: z.boolean(),
  reminderSms: z.boolean(),
  recallEmail: z.boolean(),
  privacy: z.literal(true),
  website: z.string().max(0).optional(),
}).refine((v) => !v.reminderSms || !!v.mobile, { path: ['mobile'], message: 'mobile_required' });
type PatientForm = z.infer<typeof patientSchema>;

function Steps({ step }: { step: number }) {
  const t = useTranslations('booking');
  const labels = [t('stepType'), t('stepSlot'), t('stepData'), t('stepDone')];
  return (
    <ol className="mb-8 grid grid-cols-4 gap-2" aria-label={t('progress')}>
      {labels.map((l, i) => (
        <li key={l} aria-current={i === step ? 'step' : undefined} className="text-xs font-medium sm:text-sm">
          <span className={cx('mb-2 block h-1.5 rounded-full', i <= step ? 'bg-brand-600' : 'bg-line')} />
          <span className={i === step ? 'text-ink' : 'text-muted'}>
            {i + 1}. {l}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Wizard({ info, slug }: { info: PublicInfo; slug: string }) {
  const t = useTranslations('booking');
  const tp = useTranslations('public');
  const locale = useLocale();
  const params = useSearchParams();
  const msg = useProblemMessage();
  const [step, setStep] = useState(0);
  const [typeId, setTypeId] = useState<string>(params.get('type') ?? '');
  const [isNew, setIsNew] = useState<boolean | null>(null);
  const [insurance, setInsurance] = useState<Insurance>('gkv');
  const [doctor, setDoctor] = useState<string>('');
  const [slot, setSlot] = useState<Slot | null>(null);
  const [done, setDone] = useState<{ demoMessage?: DemoMessage } | null>(null);

  const type = info.appointmentTypes.find((a) => a.id === typeId);
  const names = useMemo(() => Object.fromEntries(info.practitioners.map((d) => [d.id, doctorName(d)])), [info]);
  const consentText = (purpose: string, channel: string | null) => {
    const c = info.consentTexts.find((x) => x.purpose === purpose && x.channel === channel);
    return c ? (locale === 'en' ? c.bodyEn : c.body) : '';
  };

  const typeProblem = !type
    ? null
    : isNew === true && !type.allowNewPatients
      ? t('newNotAllowed')
      : isNew === false && !type.allowExistingPatients
        ? t('existingNotAllowed')
        : !type.insuranceTypes.includes(insurance)
          ? t('insuranceNotAllowed')
          : null;

  const form = useForm<PatientForm>({ resolver: zodResolver(patientSchema), defaultValues: { reminderEmail: true, reminderSms: false, recallEmail: false, mobile: '', website: '' } });
  const book = useMutation({
    mutationFn: (v: PatientForm) =>
      api<{ status: string; demoMessage?: DemoMessage }>(`/public/practices/${slug}/bookings`, {
        method: 'POST',
        body: {
          appointmentTypeId: typeId,
          practitionerId: slot!.practitionerId,
          start: slot!.start,
          isNewPatient: !!isNew,
          patient: { firstName: v.firstName, lastName: v.lastName, birthDate: v.birthDate, email: v.email, mobile: v.mobile || undefined, insuranceType: insurance },
          consents: { reminderEmail: v.reminderEmail, reminderSms: v.reminderSms, recallEmail: v.recallEmail },
          privacyNoticeAccepted: v.privacy,
          website: v.website || undefined,
        } satisfies BookingBody,
      }),
    onSuccess: (r) => {
      setDone(r);
      setStep(3);
    },
    onError: (e) => {
      // Someone else was faster: send the person back to pick another time.
      if ((e as { code?: string }).code === 'slot_taken') {
        setSlot(null);
        setStep(1);
      }
    },
  });

  // Move focus to the heading when the step changes, so screen readers announce the new step.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById('wizard-title')?.focus();
  }, [step]);

  const e = form.formState.errors;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-sm font-medium text-brand-700">{info.practice.name}</p>
      <h1 id="wizard-title" tabIndex={-1} className="mt-1 mb-6 text-2xl font-semibold tracking-tight focus-visible:outline-none">
        {t('title')}
      </h1>
      <Steps step={step} />

      {book.isError && step === 1 && <div className="mb-4"><Alert tone="warning">{msg(book.error)}</Alert></div>}

      {step === 0 && (
        <Card className="space-y-6 p-6">
          <Field label={t('reason')} required>
            {(p) => (
              <Select {...p} value={typeId} onChange={(ev) => setTypeId(ev.target.value)}>
                <option value="">{t('choose')}</option>
                {info.appointmentTypes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {(locale === 'en' ? a.nameEn : a.name) + ` (${tp('minutes', { n: a.durationMinutes })})`}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t('patientStatus')} <span className="text-danger" aria-hidden>*</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { v: false, l: t('existing') },
                { v: true, l: t('new') },
              ].map((o) => (
                <label key={String(o.v)} className={cx('flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm', isNew === o.v ? 'border-brand-600 bg-brand-50' : 'border-line')}>
                  <input type="radio" name="isNew" checked={isNew === o.v} onChange={() => setIsNew(o.v)} className="accent-brand-600" />
                  {o.l}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label={t('insurance')} required>
            {(p) => (
              <Select {...p} value={insurance} onChange={(ev) => setInsurance(ev.target.value as Insurance)}>
                {(['gkv', 'pkv', 'selbst'] as const).map((i) => (
                  <option key={i} value={i}>{tp(`insurance.${i}`)}</option>
                ))}
              </Select>
            )}
          </Field>
          {typeProblem && <Alert tone="warning">{typeProblem}</Alert>}
          <div className="flex justify-end">
            <Button onClick={() => setStep(1)} disabled={!type || isNew === null || !!typeProblem}>
              {t('next')}
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && type && (
        <Card className="p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted">{t('chosen')}</p>
              <p className="font-semibold">{locale === 'en' ? type.nameEn : type.name}</p>
            </div>
            <Field label={t('doctor')} className="w-64">
              {(p) => (
                <Select {...p} value={doctor} onChange={(ev) => { setDoctor(ev.target.value); setSlot(null); }}>
                  <option value="">{t('anyDoctor')}</option>
                  {type.practitionerIds.map((id) => (
                    <option key={id} value={id}>{names[id]}</option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          <SlotPicker
            queryKey={['public-slots', slug, typeId, doctor]}
            fetchSlots={(from, to) => api<Slot[]>(`/public/practices/${slug}/slots`, { query: { appointmentTypeId: typeId, from, to, practitionerId: doctor || undefined } })}
            value={slot}
            onChange={setSlot}
            practitionerNames={names}
          />
          <div className="mt-6 flex justify-between">
            <Button variant="secondary" onClick={() => setStep(0)}>{t('back')}</Button>
            <Button onClick={() => setStep(2)} disabled={!slot}>{t('next')}</Button>
          </div>
        </Card>
      )}

      {step === 2 && slot && type && (
        <form onSubmit={form.handleSubmit((v) => book.mutate(v))} noValidate>
          <Card className="mb-4 bg-brand-50 p-4 text-sm">
            <strong>{locale === 'en' ? type.nameEn : type.name}</strong> · {fmt.dateLong(slot.start, locale)}, {fmt.time(slot.start)} · {names[slot.practitionerId]}
          </Card>
          <Card className="space-y-5 p-6">
            {book.isError && <Alert tone="danger">{msg(book.error)}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('firstName')} required error={e.firstName && t('required')}>{(p) => <Input {...p} autoComplete="given-name" {...form.register('firstName')} />}</Field>
              <Field label={t('lastName')} required error={e.lastName && t('required')}>{(p) => <Input {...p} autoComplete="family-name" {...form.register('lastName')} />}</Field>
              <Field label={t('birthDate')} required error={e.birthDate && t('birthDateInvalid')}>{(p) => <Input {...p} type="date" autoComplete="bday" max={today()} {...form.register('birthDate')} />}</Field>
              <Field label={t('email')} required error={e.email && t('emailInvalid')} hint={t('emailHint')}>{(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}</Field>
              <Field label={t('mobile')} error={e.mobile && (e.mobile.message === 'mobile_required' ? t('mobileRequired') : t('mobileInvalid'))} hint={t('mobileHint')}>
                {(p) => <Input {...p} type="tel" autoComplete="tel" {...form.register('mobile')} />}
              </Field>
            </div>
            {/* Honeypot for bots: hidden from people and assistive tech. */}
            <div aria-hidden className="absolute -left-[9999px]">
              <label>Website<input tabIndex={-1} autoComplete="off" {...form.register('website')} /></label>
            </div>
            <fieldset className="space-y-3 rounded-lg border border-line p-4">
              <legend className="px-1 text-sm font-semibold">{t('consentsTitle')}</legend>
              <p className="text-xs text-muted">{t('consentsLead')}</p>
              <Checkbox label={t('reminderEmail')} description={consentText('reminder', 'email')} {...form.register('reminderEmail')} />
              <Checkbox label={t('reminderSms')} description={consentText('reminder', 'sms')} {...form.register('reminderSms')} />
              <Checkbox label={t('recallEmail')} description={consentText('recall', 'email')} {...form.register('recallEmail')} />
            </fieldset>
            <div>
              <Checkbox
                label={
                  <>
                    {t('privacyAccept')}{' '}
                    <a href="/datenschutz" target="_blank" className="text-brand-700 underline">{t('privacyLink')}</a>
                  </>
                }
                description={consentText('privacy_notice', null)}
                aria-invalid={!!e.privacy}
                {...form.register('privacy')}
              />
              {e.privacy && <p className="mt-1 text-xs font-medium text-danger">{t('privacyRequired')}</p>}
            </div>
            <div className="flex justify-between">
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>{t('back')}</Button>
              <Button type="submit" loading={book.isPending}>{t('submit')}</Button>
            </div>
          </Card>
        </form>
      )}

      {step === 3 && done && (
        <Card className="p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">{t('doneTitle')}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">{t('doneText')}</p>
          <div className="text-left">
            <DemoMailbox message={done.demoMessage} />
          </div>
        </Card>
      )}
    </div>
  );
}

function Page() {
  const { slug } = useParams<{ slug: string }>();
  const q = usePublicPractice(slug);
  if (q.isPending) return <div className="mx-auto max-w-3xl px-4 py-12"><LoadingState /></div>;
  if (q.isError) return <div className="mx-auto max-w-3xl px-4 py-12"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  return <Wizard info={q.data} slug={slug} />;
}

export default function BookingPage() {
  return (
    <Suspense>
      <Page />
    </Suspense>
  );
}

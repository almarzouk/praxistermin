'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, Card, Checkbox, ErrorState, Field, Input, LoadingState, Select, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';
import { addDays, today } from '@/lib/format';
import { doctorName, usePublicPractice } from '@/lib/public';

const schema = z
  .object({
    appointmentTypeId: z.string().uuid(),
    practitionerId: z.string().optional(),
    earliestDate: z.string().min(10),
    latestDate: z.string().min(10),
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    email: z.string().trim().email(),
    insuranceType: z.enum(['gkv', 'pkv', 'selbst']),
    privacy: z.literal(true),
    website: z.string().max(0).optional(),
  })
  .refine((v) => v.latestDate >= v.earliestDate, { path: ['latestDate'] });
type Form = z.infer<typeof schema>;

export default function WaitlistPage() {
  const { slug } = useParams<{ slug: string }>();
  const t = useTranslations('waitlistPublic');
  const tb = useTranslations('booking');
  const tp = useTranslations('public');
  const locale = useLocale();
  const msg = useProblemMessage();
  const q = usePublicPractice(slug);
  const form = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { earliestDate: today(), latestDate: addDays(today(), 14), insuranceType: 'gkv', website: '' } });
  const m = useMutation({
    mutationFn: (v: Form) =>
      api(`/public/practices/${slug}/waitlist`, {
        method: 'POST',
        body: {
          appointmentTypeId: v.appointmentTypeId,
          practitionerId: v.practitionerId || undefined,
          earliestDate: v.earliestDate,
          latestDate: v.latestDate,
          patient: { firstName: v.firstName, lastName: v.lastName, birthDate: v.birthDate, email: v.email, insuranceType: v.insuranceType },
          privacyNoticeAccepted: v.privacy,
          website: v.website || undefined,
        },
      }),
  });

  if (q.isPending) return <div className="mx-auto max-w-2xl px-4 py-12"><LoadingState /></div>;
  if (q.isError) return <div className="mx-auto max-w-2xl px-4 py-12"><ErrorState error={q.error} /></div>;
  const e = form.formState.errors;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <p className="text-sm font-medium text-brand-700">{q.data.practice.name}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t('lead')}</p>
      {m.isSuccess ? (
        <Card className="p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">{t('doneTitle')}</h2>
          <p className="mt-2 text-sm text-muted">{t('doneText')}</p>
        </Card>
      ) : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate>
          <Card className="space-y-4 p-6">
            {m.isError && <Alert tone="danger">{msg(m.error)}</Alert>}
            <Field label={tb('reason')} required error={e.appointmentTypeId && tb('required')}>
              {(p) => (
                <Select {...p} {...form.register('appointmentTypeId')}>
                  <option value="">{tb('choose')}</option>
                  {q.data.appointmentTypes.map((a) => <option key={a.id} value={a.id}>{locale === 'en' ? a.nameEn : a.name}</option>)}
                </Select>
              )}
            </Field>
            <Field label={tb('doctor')}>
              {(p) => (
                <Select {...p} {...form.register('practitionerId')}>
                  <option value="">{tb('anyDoctor')}</option>
                  {q.data.practitioners.map((d) => <option key={d.id} value={d.id}>{doctorName(d)}</option>)}
                </Select>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('earliest')} required>{(p) => <Input {...p} type="date" min={today()} {...form.register('earliestDate')} />}</Field>
              <Field label={t('latest')} required error={e.latestDate && t('periodInvalid')}>{(p) => <Input {...p} type="date" min={today()} {...form.register('latestDate')} />}</Field>
              <Field label={tb('firstName')} required error={e.firstName && tb('required')}>{(p) => <Input {...p} autoComplete="given-name" {...form.register('firstName')} />}</Field>
              <Field label={tb('lastName')} required error={e.lastName && tb('required')}>{(p) => <Input {...p} autoComplete="family-name" {...form.register('lastName')} />}</Field>
              <Field label={tb('birthDate')} required error={e.birthDate && tb('birthDateInvalid')}>{(p) => <Input {...p} type="date" max={today()} {...form.register('birthDate')} />}</Field>
              <Field label={tb('email')} required error={e.email && tb('emailInvalid')}>{(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}</Field>
              <Field label={tb('insurance')} required>
                {(p) => (
                  <Select {...p} {...form.register('insuranceType')}>
                    {(['gkv', 'pkv', 'selbst'] as const).map((i) => <option key={i} value={i}>{tp(`insurance.${i}`)}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            <div aria-hidden className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" {...form.register('website')} /></label></div>
            <Checkbox label={<>{tb('privacyAccept')} <a href="/datenschutz" target="_blank" className="text-brand-700 underline">{tb('privacyLink')}</a></>} aria-invalid={!!e.privacy} {...form.register('privacy')} />
            {e.privacy && <p className="text-xs font-medium text-danger">{tb('privacyRequired')}</p>}
            <div className="flex justify-end"><Button type="submit" loading={m.isPending}>{t('submit')}</Button></div>
          </Card>
        </form>
      )}
    </div>
  );
}

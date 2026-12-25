'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PublicPage, PublicState } from '@/components/public-page';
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

  if (q.isPending) return <PublicState><LoadingState /></PublicState>;
  if (q.isError) return <PublicState><ErrorState error={q.error} /></PublicState>;
  const e = form.formState.errors;

  return (
    <PublicPage practice={{ name: q.data.practice.name, href: `/p/${slug}` }} title={t('title')} lead={t('lead')}>
      {m.isSuccess ? (
        <Card className="p-6 sm:p-9">
          <h2 className="text-3xl font-bold tracking-[-0.035em]">{t('doneTitle')}</h2>
          <p className="mt-2 text-[1.0625rem] text-muted">{t('doneText')}</p>
        </Card>
      ) : (
        <form onSubmit={form.handleSubmit((v) => m.mutate(v))} noValidate>
          <Card className="space-y-5 p-6 sm:p-9">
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
            <div className="grid gap-5 sm:grid-cols-2">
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
            <div className="flex justify-end"><Button size="lg" type="submit" loading={m.isPending}>{t('submit')}</Button></div>
          </Card>
        </form>
      )}
    </PublicPage>
  );
}

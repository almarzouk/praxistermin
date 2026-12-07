'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { today } from '@/lib/format';
import { Button, Field, Input, Select } from './ui';

export const patientSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  insuranceType: z.enum(['gkv', 'pkv', 'selbst']),
  email: z.string().trim().email().or(z.literal('')),
  mobile: z.string().trim().regex(/^\+?[0-9 ()/-]{6,25}$/).or(z.literal('')),
});
export type PatientValues = z.infer<typeof patientSchema>;

export function PatientForm({ defaults, onSubmit, submitting, submitLabel, disabled }: { defaults?: Partial<PatientValues>; onSubmit: (v: PatientValues) => void; submitting?: boolean; submitLabel: string; disabled?: boolean }) {
  const t = useTranslations('patients');
  const tb = useTranslations('booking');
  const ti = useTranslations('public.insurance');
  const form = useForm<PatientValues>({ resolver: zodResolver(patientSchema), defaultValues: { insuranceType: 'gkv', email: '', mobile: '', ...defaults } });
  const e = form.formState.errors;
  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
        <Field label={tb('firstName')} required error={e.firstName && tb('required')}>{(p) => <Input {...p} {...form.register('firstName')} />}</Field>
        <Field label={tb('lastName')} required error={e.lastName && tb('required')}>{(p) => <Input {...p} {...form.register('lastName')} />}</Field>
        <Field label={tb('birthDate')} required error={e.birthDate && tb('birthDateInvalid')}>{(p) => <Input {...p} type="date" max={today()} {...form.register('birthDate')} />}</Field>
        <Field label={t('insurance')} required>
          {(p) => <Select {...p} {...form.register('insuranceType')}>{(['gkv', 'pkv', 'selbst'] as const).map((i) => <option key={i} value={i}>{ti(i)}</option>)}</Select>}
        </Field>
        <Field label={tb('email')} error={e.email && tb('emailInvalid')}>{(p) => <Input {...p} type="email" {...form.register('email')} />}</Field>
        <Field label={tb('mobile')} error={e.mobile && tb('mobileInvalid')}>{(p) => <Input {...p} type="tel" {...form.register('mobile')} />}</Field>
      </fieldset>
      {!disabled && (
        <div className="flex justify-end">
          <Button type="submit" loading={submitting}>{submitLabel}</Button>
        </div>
      )}
    </form>
  );
}

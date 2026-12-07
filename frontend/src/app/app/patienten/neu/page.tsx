'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { PatientForm, type PatientValues } from '@/components/patient-form';
import { RoleGate } from '@/components/staff-shell';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';

export default function NewPatientPage() {
  const t = useTranslations('patients');
  const router = useRouter();
  const create = useAction((v: PatientValues) => api<{ id: string }>('/patients', { method: 'POST', body: { ...v, email: v.email || undefined, mobile: v.mobile || undefined } }), {
    success: t('created'),
    invalidate: [['patients']],
    onSuccess: (r) => router.push(`/app/patienten/${r.id}`),
  });
  return (
    <RoleGate roles={['admin', 'mfa']}>
      <PageHeader title={t('new')} back={{ href: '/app/patienten', label: t('title') }} />
      <Card className="max-w-3xl p-6">
        <PatientForm onSubmit={(v) => create.mutate(v)} submitting={create.isPending} submitLabel={t('create')} />
      </Card>
    </RoleGate>
  );
}

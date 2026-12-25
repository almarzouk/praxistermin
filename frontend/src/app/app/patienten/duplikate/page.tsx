'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import { useAction } from '@/lib/hooks';

interface Group {
  last_name: string;
  first_name: string;
  birth_date: string;
  patients: { id: string; patientNumber: string; firstName: string; lastName: string; createdAt: string }[];
}

function Duplicates() {
  const t = useTranslations('duplicates');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['duplicates'], queryFn: () => api<Group[]>('/patients/duplicates') });
  const [pending, setPending] = useState<{ keep: string; drop: string } | null>(null);
  const merge = useAction(() => api(`/patients/${pending!.keep}/merge`, { method: 'POST', body: { duplicateId: pending!.drop } }), {
    success: t('merged'),
    invalidate: [['duplicates'], ['patients']],
    onSuccess: () => setPending(null),
  });
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} back={{ href: '/app/patienten', label: t('back') }} />
      {q.isPending && <LoadingState />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && <Card><EmptyState title={t('none')} /></Card>}
      <div className="space-y-4">
        {q.data?.map((g) => {
          const [keep, ...rest] = [...g.patients].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          return (
            <Card key={g.patients.map((p) => p.id).join()} className="p-6">
              <p className="text-lg font-bold tracking-tight">{keep.lastName}, {keep.firstName} · {fmt.birth(g.birth_date)}</p>
              <ul className="mt-3 space-y-2 text-[0.9375rem]">
                {g.patients.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-surface py-2 pr-2.5 pl-5 min-h-13">
                    <span><Link className="font-semibold text-brand-700 hover:underline" href={`/app/patienten/${p.id}`}>{p.patientNumber}</Link> · {t('created', { date: fmt.date(p.createdAt, locale) })}{p.id === keep.id && <span className="ml-2 text-sm font-semibold text-success">{t('keep')}</span>}</span>
                    {rest.some((r) => r.id === p.id) && <Button size="sm" variant="secondary" onClick={() => setPending({ keep: keep.id, drop: p.id })}>{t('mergeInto', { number: keep.patientNumber })}</Button>}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      <ConfirmDialog open={!!pending} onClose={() => setPending(null)} onConfirm={() => merge.mutate()} title={t('confirmTitle')} confirmLabel={t('confirm')} loading={merge.isPending}>
        {t('confirmText')}
      </ConfirmDialog>
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin', 'mfa']}><Duplicates /></RoleGate>;
}

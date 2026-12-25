'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Funnel } from '@/components/start/parts';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { channelName, fmt } from '@/lib/format';
import { useAction, useTypes } from '@/lib/hooks';

interface Campaign {
  id: string;
  name: string;
  category: string;
  channel: string;
  status: 'draft' | 'sending' | 'sent';
  monthsSinceLastVisit: number;
  sentAt: string | null;
  createdAt: string;
  typeName: string;
  targets: number;
  sent: number;
  booked: number;
  optedOut: number;
}
const campaignTone = { draft: 'gray', sending: 'amber', sent: 'green' } as const;

function CreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('recall');
  const tc = useTranslations('common');
  const types = useTypes();
  const router = useRouter();
  const [v, setV] = useState({ name: '', category: 'vorsorge', appointmentTypeId: '', monthsSinceLastVisit: 12, channel: 'email' });
  const save = useAction(() => api<{ id: string }>('/recall-campaigns', { method: 'POST', body: v }), { invalidate: [['recall']], onSuccess: (r) => router.push(`/app/recall/${r.id}`) });
  return (
    <Modal open={open} onClose={onClose} title={t('new')} footer={<><Button variant="secondary" onClick={onClose}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={v.name.length < 3 || !v.appointmentTypeId}>{t('create')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('name')} required className="sm:col-span-2">{(p) => <Input {...p} value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={t('namePlaceholder')} />}</Field>
        <Field label={t('category')}>{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{(['vorsorge', 'impfung', 'kontrolle'] as const).map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</Select>}</Field>
        <Field label={t('type')} required>{(p) => <Select {...p} value={v.appointmentTypeId} onChange={(e) => setV({ ...v, appointmentTypeId: e.target.value })}><option value="">–</option>{types.data?.filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
        <Field label={t('months')} hint={t('monthsHint')}>{(p) => <Input {...p} type="number" min={1} max={60} value={v.monthsSinceLastVisit} onChange={(e) => setV({ ...v, monthsSinceLastVisit: Number(e.target.value) })} />}</Field>
        <Field label={t('channel')}>{(p) => <Select {...p} value={v.channel} onChange={(e) => setV({ ...v, channel: e.target.value })}><option value="email">E-Mail</option><option value="sms">SMS</option></Select>}</Field>
      </div>
      <div className="mt-4"><Alert tone="info">{t('consentOnly')}</Alert></div>
    </Modal>
  );
}

function Campaigns() {
  const t = useTranslations('recall');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['recall'], queryFn: () => api<Campaign[]>('/recall-campaigns') });
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} actions={<Button onClick={() => setOpen(true)}><Plus className="size-4" aria-hidden />{t('new')}</Button>} />
      {q.isPending && <LoadingState />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.length === 0 && <Card><EmptyState title={t('empty')} /></Card>}
      {!!q.data?.length && (
        <ul className="grid gap-4" aria-label={t('title')}>
          {q.data.map((c) => (
            <li key={c.id}>
              <Card className="grid gap-x-12 gap-y-6 px-6 pt-6 pb-7 sm:px-8 lg:grid-cols-2">
                <div className="flex min-w-0 flex-col items-start gap-3">
                  <Badge tone={campaignTone[c.status]}>{t(`st.${c.status}`)}{c.sentAt && `, ${fmt.date(c.sentAt, locale)}`}</Badge>
                  <Link href={`/app/recall/${c.id}`} className="rounded-lg text-[1.625rem] leading-[1.15] font-bold tracking-[-0.03em] hover:underline hover:decoration-2 hover:underline-offset-4">{c.name}</Link>
                  <p className="text-[0.9375rem] text-muted">{c.typeName} · {t('monthsShort', { n: c.monthsSinceLastVisit })} · {channelName(c.channel)}</p>
                </div>
                {c.targets > 0 ? (
                  <div>
                    <Funnel steps={[{ label: t('targets'), value: c.targets }, { label: t('sent'), value: c.sent }, { label: t('booked'), value: c.booked }]} />
                    <p className="mt-3 text-sm text-muted">{t('optedOut')}: {c.optedOut}</p>
                  </div>
                ) : <p className="self-center text-[0.9375rem] text-muted">{t('draftHint')}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <CreateDialog key={String(open)} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin']}><Campaigns /></RoleGate>;
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Select, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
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
        <Field label={t('type')} required>{(p) => <Select {...p} value={v.appointmentTypeId} onChange={(e) => setV({ ...v, appointmentTypeId: e.target.value })}><option value="">—</option>{types.data?.filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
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
      <Card>
        {q.isPending && <div className="p-4"><LoadingState /></div>}
        {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
        {q.data?.length === 0 && <EmptyState title={t('empty')} />}
        {!!q.data?.length && (
          <Table caption={t('title')}>
            <thead><tr><Th>{t('name')}</Th><Th>{t('statusLabel')}</Th><Th className="text-right">{t('sent')}</Th><Th className="text-right">{t('booked')}</Th><Th className="text-right">{t('optedOut')}</Th></tr></thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id}>
                  <Td><Link href={`/app/recall/${c.id}`} className="font-medium text-brand-700 hover:underline">{c.name}</Link><span className="block text-xs text-muted">{c.typeName} · {t('monthsShort', { n: c.monthsSinceLastVisit })} · {c.channel.toUpperCase()}</span></Td>
                  <Td><Badge tone={campaignTone[c.status]}>{t(`st.${c.status}`)}</Badge>{c.sentAt && <span className="block text-xs text-muted">{fmt.date(c.sentAt, locale)}</span>}</Td>
                  <Td className="tabular text-right">{c.sent}</Td>
                  <Td className="tabular text-right">{c.booked}{c.sent > 0 && <span className="block text-xs text-muted">{fmt.percent(c.booked / c.sent, locale)}</span>}</Td>
                  <Td className="tabular text-right">{c.optedOut}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <CreateDialog key={String(open)} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin']}><Campaigns /></RoleGate>;
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Figures } from '@/components/start/parts';
import { Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, ErrorState, LoadingState, PageHeader, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { channelName, fmt } from '@/lib/format';
import { useAction } from '@/lib/hooks';

interface Detail {
  id: string;
  name: string;
  channel: string;
  status: 'draft' | 'sending' | 'sent';
  monthsSinceLastVisit: number;
  sentAt: string | null;
  eligible: number;
  targets: { id: string; status: string; sentAt: string | null; patientId: string; patientName: string; lastVisitAt: string | null }[];
  events: { id: string; kind: string; createdAt: string }[];
}
const targetTone: Record<string, 'gray' | 'blue' | 'green' | 'amber' | 'red'> = { pending: 'gray', sent: 'blue', booked: 'green', skipped: 'amber', opted_out: 'red' };

function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('recall');
  const locale = useLocale();
  const [confirm, setConfirm] = useState(false);
  const [pick, setPick] = useState('');
  const q = useQuery({ queryKey: ['recall', id], queryFn: () => api<Detail>(`/recall-campaigns/${id}`), refetchInterval: (query) => (query.state.data?.status === 'sending' ? 3000 : false) });
  const send = useAction(() => api<{ targets: number }>(`/recall-campaigns/${id}/send`, { method: 'POST' }), { success: t('started'), invalidate: [['recall']], onSuccess: () => setConfirm(false) });
  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const c = q.data;
  const count = (s: string) => c.targets.filter((x) => x.status === s).length;
  return (
    <>
      <PageHeader
        back={{ href: '/app/recall', label: t('title') }}
        title={c.name}
        description={`${t('monthsShort', { n: c.monthsSinceLastVisit })} · ${channelName(c.channel)}`}
        actions={c.status === 'draft' && <Button onClick={() => setConfirm(true)} disabled={c.eligible === 0}><Send className="size-4" aria-hidden />{t('send', { n: c.eligible })}</Button>}
      />
      <Figures
        label={c.name}
        cells={[
          { key: '', label: c.status === 'draft' ? t('eligible') : t('targets'), value: c.status === 'draft' ? c.eligible : c.targets.length },
          { key: 'sent', label: t('sent'), value: count('sent') + count('booked') },
          { key: 'booked', label: t('booked'), value: count('booked') },
          { key: 'opted_out', label: t('optedOut'), value: count('opted_out') },
        ].map((x) => (c.targets.length ? { ...x, active: pick === x.key, onClick: () => setPick(x.key) } : x))}
      />
      <Card className="mt-6">
        <CardHeader title={t('targets')} action={<Badge>{t(`st.${c.status}`)}</Badge>} />
        {c.targets.length === 0 ? <EmptyState title={c.status === 'draft' ? t('draftHint') : t('noTargets')} /> : (
          <Table caption={t('targets')}>
            <thead><tr><Th>{t('patient')}</Th><Th>{t('lastVisit')}</Th><Th>{t('statusLabel')}</Th></tr></thead>
            <tbody>
              {c.targets.filter((x) => !pick || x.status === pick || (pick === 'sent' && x.status === 'booked')).map((x) => (
                <tr key={x.id}>
                  <Td><Link href={`/app/patienten/${x.patientId}`} className="font-medium text-brand-700 hover:underline">{x.patientName}</Link></Td>
                  <Td className="tabular">{x.lastVisitAt ? fmt.date(x.lastVisitAt, locale) : '–'}</Td>
                  <Td><Badge tone={targetTone[x.status] ?? 'gray'}>{t(`target.${x.status}` as 'target.pending')}</Badge></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => send.mutate()} title={t('sendTitle')} confirmLabel={t('send', { n: c.eligible })} loading={send.isPending}>
        {t('sendText', { n: c.eligible })}
      </ConfirmDialog>
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin']}><CampaignDetail /></RoleGate>;
}

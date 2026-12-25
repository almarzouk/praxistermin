'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { DemoMailbox } from '@/components/demo-mailbox';
import { SlotPicker } from '@/components/slot-picker';
import { PublicPage, PublicState } from '@/components/public-page';
import { Alert, Button, Card, ErrorState, LinkButton, LoadingState, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';
import type { DemoMessage, Slot } from '@/lib/types';

interface Recall {
  status: string;
  appointmentType: { id: string; name: string; nameEn: string; durationMinutes: number };
  practice: string;
  channel: string;
}

export default function RecallPage() {
  const { slug, token } = useParams<{ slug: string; token: string }>();
  const t = useTranslations('recallPublic');
  const locale = useLocale();
  const msg = useProblemMessage();
  const base = `/public/practices/${slug}/recall/${token}`;
  const [slot, setSlot] = useState<Slot | null>(null);
  const q = useQuery({ queryKey: ['recall', token], queryFn: () => api<Recall>(base) });
  const book = useMutation({ mutationFn: () => api<{ manageToken: string; demoMessage?: DemoMessage }>(`${base}/book`, { method: 'POST', body: { start: slot!.start, practitionerId: slot!.practitionerId } }) });
  const optOut = useMutation({ mutationFn: () => api(`${base}/opt-out`, { method: 'POST' }) });

  if (q.isPending) return <PublicState><LoadingState /></PublicState>;
  if (q.isError) return <PublicState><ErrorState error={q.error} /></PublicState>;
  const r = q.data;
  const typeName = locale === 'en' ? r.appointmentType.nameEn : r.appointmentType.name;

  return (
    <PublicPage practice={{ name: r.practice, href: `/p/${slug}` }} title={t('title', { type: typeName })} lead={t('lead')}>
      {optOut.isSuccess || r.status === 'opted_out' ? (
        <Alert tone="success">{t('optedOut')}</Alert>
      ) : book.isSuccess ? (
        <Card className="p-6 sm:p-9">
          <h2 className="text-3xl font-bold tracking-[-0.035em]">{t('bookedTitle')}</h2>
          <LinkButton className="mt-5" href={`/p/${slug}/termin/${book.data.manageToken}`}>{t('manage')}</LinkButton>
          <DemoMailbox message={book.data.demoMessage} />
        </Card>
      ) : r.status === 'booked' ? (
        <Alert tone="info">{t('alreadyBooked')}</Alert>
      ) : (
        <Card className="p-6 sm:p-9">
          {book.isError && <div className="mb-4"><Alert tone="danger">{msg(book.error)}</Alert></div>}
          <SlotPicker queryKey={['recall-slots', token]} fetchSlots={(from, to) => api<Slot[]>(`${base}/slots`, { query: { from, to } })} value={slot} onChange={setSlot} />
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <Button variant="ghost" onClick={() => optOut.mutate()} loading={optOut.isPending}>{t('optOut')}</Button>
            <Button onClick={() => book.mutate()} disabled={!slot} loading={book.isPending}>{t('book')}</Button>
          </div>
        </Card>
      )}
    </PublicPage>
  );
}

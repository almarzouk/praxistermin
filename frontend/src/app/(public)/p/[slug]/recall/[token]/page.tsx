'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { DemoMailbox } from '@/components/demo-mailbox';
import { SlotPicker } from '@/components/slot-picker';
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

  if (q.isPending) return <div className="mx-auto max-w-3xl px-4 py-12"><LoadingState /></div>;
  if (q.isError) return <div className="mx-auto max-w-3xl px-4 py-12"><ErrorState error={q.error} /></div>;
  const r = q.data;
  const typeName = locale === 'en' ? r.appointmentType.nameEn : r.appointmentType.name;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-sm font-medium text-brand-700">{r.practice}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t('title', { type: typeName })}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t('lead')}</p>
      {optOut.isSuccess || r.status === 'opted_out' ? (
        <Alert tone="success">{t('optedOut')}</Alert>
      ) : book.isSuccess ? (
        <Card className="p-8 text-center">
          <h2 className="text-xl font-semibold">{t('bookedTitle')}</h2>
          <LinkButton className="mt-5" href={`/p/${slug}/termin/${book.data.manageToken}`}>{t('manage')}</LinkButton>
          <div className="text-left"><DemoMailbox message={book.data.demoMessage} /></div>
        </Card>
      ) : r.status === 'booked' ? (
        <Alert tone="info">{t('alreadyBooked')}</Alert>
      ) : (
        <Card className="p-6">
          {book.isError && <div className="mb-4"><Alert tone="danger">{msg(book.error)}</Alert></div>}
          <SlotPicker queryKey={['recall-slots', token]} fetchSlots={(from, to) => api<Slot[]>(`${base}/slots`, { query: { from, to } })} value={slot} onChange={setSlot} />
          <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-5">
            <Button variant="ghost" onClick={() => optOut.mutate()} loading={optOut.isPending}>{t('optOut')}</Button>
            <Button onClick={() => book.mutate()} disabled={!slot} loading={book.isPending}>{t('book')}</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

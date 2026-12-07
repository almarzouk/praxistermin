'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Hourglass } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { DemoMailbox } from '@/components/demo-mailbox';
import { Alert, Button, Card, ErrorState, LinkButton, LoadingState, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import type { DemoMessage } from '@/lib/types';

interface Offer {
  startsAt: string;
  expiresAt: string;
  appointmentType: { name: string; nameEn: string; durationMinutes: number };
  practitioner: string;
  practice: string;
}

export default function OfferPage() {
  const { slug, token } = useParams<{ slug: string; token: string }>();
  const t = useTranslations('offer');
  const locale = useLocale();
  const msg = useProblemMessage();
  const q = useQuery({ queryKey: ['offer', token], queryFn: () => api<Offer>(`/public/practices/${slug}/waitlist-offers/${token}`) });
  const m = useMutation({
    mutationFn: () => api<{ startsAt: string; manageToken: string; demoMessage?: DemoMessage }>(`/public/practices/${slug}/waitlist-offers/${token}/accept`, { method: 'POST' }),
  });
  if (q.isPending) return <div className="mx-auto max-w-xl px-4 py-12"><LoadingState /></div>;
  if (q.isError) return <div className="mx-auto max-w-xl px-4 py-12"><ErrorState error={q.error} /></div>;
  const o = q.data;
  return (
    <div className="mx-auto max-w-xl px-4 py-14">
      <Card className="p-8">
        <p className="text-sm font-medium text-brand-700">{o.practice}</p>
        <h1 className="mt-1 text-2xl font-semibold">{m.isSuccess ? t('acceptedTitle') : t('title')}</h1>
        <p className="mt-4 text-lg font-semibold">{fmt.dateLong(o.startsAt, locale)}, {fmt.time(o.startsAt)}</p>
        <p className="text-sm text-muted">{locale === 'en' ? o.appointmentType.nameEn : o.appointmentType.name} · {o.practitioner}</p>
        {!m.isSuccess && (
          <>
            <p className="mt-4 inline-flex items-center gap-2 text-sm text-warning"><Hourglass className="size-4" aria-hidden />{t('expires', { date: fmt.dateTime(o.expiresAt, locale) })}</p>
            {m.isError && <div className="mt-4"><Alert tone="danger">{msg(m.error)}</Alert></div>}
            <Button size="lg" className="mt-6 w-full" onClick={() => m.mutate()} loading={m.isPending}>{t('accept')}</Button>
          </>
        )}
        {m.isSuccess && (
          <>
            <LinkButton className="mt-6" href={`/p/${slug}/termin/${m.data.manageToken}`}>{t('manage')}</LinkButton>
            <DemoMailbox message={m.data.demoMessage} />
          </>
        )}
      </Card>
    </div>
  );
}

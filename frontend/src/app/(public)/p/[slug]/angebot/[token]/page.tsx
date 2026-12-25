'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Hourglass } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { DemoMailbox } from '@/components/demo-mailbox';
import { PublicPage, PublicState } from '@/components/public-page';
import { DayStrip } from '@/components/tracks';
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
  if (q.isPending) return <PublicState><LoadingState /></PublicState>;
  if (q.isError) return <PublicState><ErrorState error={q.error} /></PublicState>;
  const o = q.data;
  return (
    <PublicPage practice={{ name: o.practice, href: `/p/${slug}` }} title={m.isSuccess ? t('acceptedTitle') : t('title')}>
      <Card className="p-6 sm:p-9">
        <p className="text-3xl leading-tight font-bold tracking-[-0.035em]">{fmt.dayName(o.startsAt, locale)}, {fmt.time(o.startsAt)}</p>
        <p className="mt-1.5 mb-6 text-[1.0625rem] text-muted">{locale === 'en' ? o.appointmentType.nameEn : o.appointmentType.name}, {o.practitioner}</p>
        <DayStrip startsAt={o.startsAt} endsAt={new Date(Date.parse(o.startsAt) + o.appointmentType.durationMinutes * 60_000).toISOString()} />
        {!m.isSuccess && (
          <>
            <p className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#ffe9ad] px-4 py-2 text-[0.9375rem] font-semibold text-[#5a3b00]"><Hourglass className="size-4" aria-hidden />{t('expires', { date: fmt.dateTime(o.expiresAt, locale) })}</p>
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
    </PublicPage>
  );
}

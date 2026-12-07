'use client';

import { useMutation } from '@tanstack/react-query';
import { CalendarCheck2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { DemoMailbox } from '@/components/demo-mailbox';
import { Alert, Button, Card, LinkButton, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import type { DemoMessage } from '@/lib/types';

/** Confirmation needs a click: mail scanners that open links must not confirm bookings. */
export default function ConfirmPage() {
  const { slug, token } = useParams<{ slug: string; token: string }>();
  const t = useTranslations('confirm');
  const locale = useLocale();
  const msg = useProblemMessage();
  const m = useMutation({
    mutationFn: () => api<{ status: string; manageToken: string; startsAt: string; demoMessage?: DemoMessage }>(`/public/practices/${slug}/bookings/confirm`, { method: 'POST', body: { token } }),
  });
  return (
    <div className="mx-auto max-w-xl px-4 py-14">
      <Card className="p-8 text-center">
        <CalendarCheck2 className="mx-auto size-12 text-brand-600" aria-hidden />
        {!m.isSuccess ? (
          <>
            <h1 className="mt-3 text-2xl font-semibold">{t('title')}</h1>
            <p className="mt-2 text-sm text-muted">{t('lead')}</p>
            {m.isError && <div className="mt-4 text-left"><Alert tone="danger">{msg(m.error)}</Alert></div>}
            <Button size="lg" className="mt-6" onClick={() => m.mutate()} loading={m.isPending}>
              {t('button')}
            </Button>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-2xl font-semibold">{t('doneTitle')}</h1>
            <p className="mt-2 text-muted">{t('doneText', { date: fmt.dateLong(m.data.startsAt, locale), time: fmt.time(m.data.startsAt) })}</p>
            <LinkButton className="mt-6" href={`/p/${slug}/termin/${m.data.manageToken}`}>
              {t('manage')}
            </LinkButton>
            <div className="text-left"><DemoMailbox message={m.data.demoMessage} /></div>
          </>
        )}
      </Card>
    </div>
  );
}

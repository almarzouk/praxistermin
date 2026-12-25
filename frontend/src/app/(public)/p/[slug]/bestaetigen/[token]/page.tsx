'use client';

import { useMutation } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { DemoMailbox } from '@/components/demo-mailbox';
import { PublicPage } from '@/components/public-page';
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
    <PublicPage title={m.isSuccess ? t('doneTitle') : t('title')}>
      <Card className="p-6 sm:p-9">
        {!m.isSuccess ? (
          <>
            <p className="text-xl font-semibold tracking-[-0.02em]">{t('lead')}</p>
            {m.isError && <div className="mt-4"><Alert tone="danger">{msg(m.error)}</Alert></div>}
            <Button size="lg" className="mt-6" onClick={() => m.mutate()} loading={m.isPending}>
              {t('button')}
            </Button>
          </>
        ) : (
          <>
            <p className="text-xl font-semibold tracking-[-0.02em]">{t('doneText', { date: fmt.dateLong(m.data.startsAt, locale), time: fmt.time(m.data.startsAt) })}</p>
            <LinkButton size="lg" className="mt-6" href={`/p/${slug}/termin/${m.data.manageToken}`}>
              {t('manage')}
            </LinkButton>
            <DemoMailbox message={m.data.demoMessage} />
          </>
        )}
      </Card>
    </PublicPage>
  );
}

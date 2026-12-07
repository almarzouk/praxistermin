'use client';

import { useTranslations } from 'next-intl';
import { QueueBoard } from '@/components/queue-board';
import { PageHeader } from '@/components/ui';

export default function WaitingRoomPage() {
  const t = useTranslations('queue');
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} />
      <QueueBoard />
    </>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { QueueBoard } from '@/components/queue-board';

export default function WaitingRoomPage() {
  const t = useTranslations('queue');
  return <QueueBoard title={t('title')} lead={t('lead')} />;
}

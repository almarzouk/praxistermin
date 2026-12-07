'use client';

import { useTranslations } from 'next-intl';
import { QueueBoard } from '@/components/queue-board';
import { RoleGate } from '@/components/staff-shell';
import { PageHeader } from '@/components/ui';
import { useMe } from '@/lib/session';

export default function MyDayPage() {
  const t = useTranslations('queue');
  const me = useMe();
  return (
    <RoleGate roles={['arzt']}>
      <PageHeader title={t('myDay')} description={t('myDayLead')} />
      <QueueBoard practitionerId={me.data?.practitionerId} />
    </RoleGate>
  );
}

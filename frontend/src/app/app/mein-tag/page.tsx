'use client';

import { useTranslations } from 'next-intl';
import { QueueBoard } from '@/components/queue-board';
import { RoleGate } from '@/components/staff-shell';
import { useMe } from '@/lib/session';

export default function MyDayPage() {
  const t = useTranslations('queue');
  const me = useMe();
  return (
    <RoleGate roles={['arzt']}>
      <QueueBoard title={t('myDay')} lead={t('myDayLead')} practitionerId={me.data?.practitionerId} />
    </RoleGate>
  );
}

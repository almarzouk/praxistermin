'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AuditAdmin, ConsentTextsAdmin, PrivacyAdmin, UsersAdmin } from '@/components/settings/admin';
import { RoleGate } from '@/components/staff-shell';
import { PageHeader, Tabs } from '@/components/ui';

type Tab = 'users' | 'audit' | 'privacy' | 'consents';

export default function AdminPage() {
  const t = useTranslations('admin');
  const [tab, setTab] = useState<Tab>('users');
  return (
    <RoleGate roles={['admin']}>
      <PageHeader title={t('title')} description={t('lead')} />
      <div className="mb-6 overflow-x-auto">
        <Tabs label={t('title')} value={tab} onChange={setTab} items={(['users', 'audit', 'privacy', 'consents'] as const).map((v) => ({ value: v, label: t(`tab.${v}`) }))} />
      </div>
      {tab === 'users' && <UsersAdmin />}
      {tab === 'audit' && <AuditAdmin />}
      {tab === 'privacy' && <PrivacyAdmin />}
      {tab === 'consents' && <ConsentTextsAdmin />}
    </RoleGate>
  );
}

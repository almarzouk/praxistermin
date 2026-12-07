'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DoctorsSettings } from '@/components/settings/doctors';
import { GeneralSettings, LocationsSettings } from '@/components/settings/general';
import { DisplaysSettings, HolidaysSettings, ResourcesSettings } from '@/components/settings/resources';
import { TypesSettings } from '@/components/settings/types';
import { RoleGate } from '@/components/staff-shell';
import { PageHeader, Tabs } from '@/components/ui';

type Tab = 'general' | 'doctors' | 'types' | 'resources' | 'displays' | 'holidays';

export default function PracticeSettingsPage() {
  const t = useTranslations('settings');
  const [tab, setTab] = useState<Tab>('general');
  return (
    <RoleGate roles={['admin']}>
      <PageHeader title={t('title')} description={t('lead')} />
      <div className="mb-6 overflow-x-auto">
        <Tabs label={t('title')} value={tab} onChange={setTab} items={(['general', 'doctors', 'types', 'resources', 'displays', 'holidays'] as const).map((v) => ({ value: v, label: t(`tab.${v}`) }))} />
      </div>
      {tab === 'general' && <div className="space-y-6"><GeneralSettings /><LocationsSettings /></div>}
      {tab === 'doctors' && <DoctorsSettings />}
      {tab === 'types' && <TypesSettings />}
      {tab === 'resources' && <ResourcesSettings />}
      {tab === 'displays' && <DisplaysSettings />}
      {tab === 'holidays' && <HolidaysSettings />}
    </RoleGate>
  );
}

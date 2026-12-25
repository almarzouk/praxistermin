'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, Badge, Button, Card, CardHeader, Field, Input, LoadingState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { useMe } from '@/lib/session';

export default function AccountPage() {
  const t = useTranslations('account');
  const tn = useTranslations('nav.role');
  const me = useMe();
  const [v, setV] = useState({ currentPassword: '', newPassword: '', repeat: '' });
  const change = useAction(() => api('/auth/password', { method: 'POST', body: { currentPassword: v.currentPassword, newPassword: v.newPassword } }), { success: t('changed'), onSuccess: () => setV({ currentPassword: '', newPassword: '', repeat: '' }) });
  if (!me.data) return <LoadingState />;
  const u = me.data;
  const mismatch = v.repeat.length > 0 && v.repeat !== v.newPassword;
  return (
    <>
      <PageHeader title={t('title')} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('profile')} />
          <dl className="space-y-4 px-6 pt-1 pb-6 text-[0.9375rem]">
            <div><dt className="text-muted">{t('name')}</dt><dd className="text-[1.0625rem] font-semibold">{u.firstName} {u.lastName}</dd></div>
            <div><dt className="text-muted">{t('email')}</dt><dd className="text-[1.0625rem] font-semibold">{u.email}</dd></div>
            <div><dt className="text-muted">{t('practices')}</dt><dd><ul className="mt-1 space-y-1">{u.memberships.map((m) => <li key={m.practiceId}>{m.name} <Badge>{tn(m.role)}</Badge></li>)}</ul></dd></div>
          </dl>
        </Card>
        <Card>
          <CardHeader title={t('password')} description={t('passwordLead')} />
          <form className="space-y-4 px-6 pt-1 pb-6" onSubmit={(e) => { e.preventDefault(); change.mutate(); }}>
            {u.isDemo && <Alert tone="warning">{t('demoNote')}</Alert>}
            <Field label={t('current')}>{(p) => <Input {...p} type="password" autoComplete="current-password" value={v.currentPassword} onChange={(e) => setV({ ...v, currentPassword: e.target.value })} />}</Field>
            <Field label={t('new')} hint={t('newHint')}>{(p) => <Input {...p} type="password" autoComplete="new-password" minLength={12} value={v.newPassword} onChange={(e) => setV({ ...v, newPassword: e.target.value })} />}</Field>
            <Field label={t('repeat')} error={mismatch ? t('mismatch') : undefined}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={v.repeat} onChange={(e) => setV({ ...v, repeat: e.target.value })} />}</Field>
            <div className="flex justify-end"><Button type="submit" loading={change.isPending} disabled={u.isDemo || v.newPassword.length < 12 || v.newPassword !== v.repeat || !v.currentPassword}>{t('submit')}</Button></div>
          </form>
        </Card>
      </div>
    </>
  );
}

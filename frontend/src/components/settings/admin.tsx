'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { channelName, fmt } from '@/lib/format';
import { drName, useAction, usePractitioners } from '@/lib/hooks';
import type { Page, Role } from '@/lib/types';
import { Alert, Badge, Button, Card, CardHeader, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingState, Modal, Pagination, Select, Table, Td, Textarea, Th } from '../ui';

interface Member { membershipId: string; userId: string; email: string; firstName: string; lastName: string; role: Role; practitionerId: string | null; isActive: boolean; isDemo: boolean; lastLoginAt: string | null }

export function UsersAdmin() {
  const t = useTranslations('admin');
  const tn = useTranslations('nav.role');
  const tc = useTranslations('common');
  const locale = useLocale();
  const docs = usePractitioners();
  const q = useQuery({ queryKey: ['users'], queryFn: () => api<Member[]>('/users') });
  const [nu, setNu] = useState<{ email: string; firstName: string; lastName: string; role: Role; practitionerId: string; password: string } | null>(null);
  const inv = [['users']];
  const create = useAction(() => api('/users', { method: 'POST', body: { ...nu, practitionerId: nu!.role === 'arzt' ? nu!.practitionerId : undefined } }), { invalidate: inv, onSuccess: () => setNu(null) });
  const patch = useAction((p: { id: string; body: Record<string, unknown> }) => api(`/users/${p.id}`, { method: 'PATCH', body: p.body }), { invalidate: inv });
  return (
    <Card>
      <CardHeader title={t('users')} description={t('usersLead')} action={<Button size="sm" onClick={() => setNu({ email: '', firstName: '', lastName: '', role: 'mfa', practitionerId: '', password: '' })}>{t('addUser')}</Button>} />
      {q.isPending && <div className="p-4"><LoadingState /></div>}
      {q.isError && <ErrorState error={q.error} />}
      {q.data && (
        <Table caption={t('users')}>
          <thead><tr><Th>{t('name')}</Th><Th>{t('role')}</Th><Th className="hidden md:table-cell">{t('lastLogin')}</Th><Th>{t('active')}</Th></tr></thead>
          <tbody>
            {q.data.map((m) => (
              <tr key={m.membershipId}>
                <Td><span className="font-medium">{m.firstName} {m.lastName}</span>{m.isDemo && <Badge tone="amber" className="ml-2">Demo</Badge>}<span className="block text-xs text-muted">{m.email}</span></Td>
                <Td>
                  <Select aria-label={t('role')} value={m.role} className="h-8 w-40" onChange={(e) => patch.mutate({ id: m.membershipId, body: { role: e.target.value } })}>
                    {(['admin', 'mfa', 'arzt'] as const).map((r) => <option key={r} value={r}>{tn(r)}</option>)}
                  </Select>
                  {m.role === 'arzt' && m.practitionerId && <span className="block text-xs text-muted">{drName(docs.data?.find((d) => d.id === m.practitionerId))}</span>}
                </Td>
                <Td className="tabular hidden text-sm md:table-cell">{m.lastLoginAt ? fmt.dateTime(m.lastLoginAt, locale) : '–'}</Td>
                <Td><input type="checkbox" aria-label={t('active')} className="size-4 accent-brand-600" checked={m.isActive} onChange={(e) => patch.mutate({ id: m.membershipId, body: { isActive: e.target.checked } })} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal open={!!nu} onClose={() => setNu(null)} title={t('addUser')} footer={<><Button variant="secondary" onClick={() => setNu(null)}>{tc('cancel')}</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={!nu || nu.password.length < 12 || (nu.role === 'arzt' && !nu.practitionerId)}>{tc('save')}</Button></>}>
        {nu && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('firstName')}>{(p) => <Input {...p} value={nu.firstName} onChange={(e) => setNu({ ...nu, firstName: e.target.value })} />}</Field>
            <Field label={t('lastName')}>{(p) => <Input {...p} value={nu.lastName} onChange={(e) => setNu({ ...nu, lastName: e.target.value })} />}</Field>
            <Field label={t('email')} className="sm:col-span-2">{(p) => <Input {...p} type="email" autoComplete="off" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} />}</Field>
            <Field label={t('role')}>{(p) => <Select {...p} value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value as Role })}>{(['admin', 'mfa', 'arzt'] as const).map((r) => <option key={r} value={r}>{tn(r)}</option>)}</Select>}</Field>
            {nu.role === 'arzt' && <Field label={t('doctor')}>{(p) => <Select {...p} value={nu.practitionerId} onChange={(e) => setNu({ ...nu, practitionerId: e.target.value })}><option value="">–</option>{docs.data?.map((d) => <option key={d.id} value={d.id}>{drName(d)}</option>)}</Select>}</Field>}
            <Field label={t('initialPassword')} hint={t('passwordHint')} className="sm:col-span-2">{(p) => <Input {...p} type="password" autoComplete="new-password" value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} />}</Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

interface AuditRow { id: string; action: string; entityType: string; entityId: string | null; createdAt: string; metadata: Record<string, unknown> | null; userName: string | null }

export function AuditAdmin() {
  const t = useTranslations('admin');
  const locale = useLocale();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const q = useQuery({ queryKey: ['audit', page, action], queryFn: () => api<Page<AuditRow>>('/audit-events', { query: { page, pageSize: 25, action } }), placeholderData: keepPreviousData });
  return (
    <Card>
      <CardHeader title={t('audit')} description={t('auditLead')} action={
        <Select aria-label={t('filterAction')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="h-8 w-56">
          <option value="">{t('allActions')}</option>
          {['auth.login', 'auth.login_failed', 'patient.viewed', 'patient.exported', 'patient.erased', 'appointment.viewed', 'appointment.created', 'appointment.cancelled', 'appointment.moved', 'recall.started', 'retention.run'].map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
      } />
      {q.isPending && <div className="p-4"><LoadingState /></div>}
      {q.isError && <ErrorState error={q.error} />}
      {q.data?.items.length === 0 && <EmptyState title={t('noEvents')} />}
      {!!q.data?.items.length && (
        <>
          <Table caption={t('audit')}>
            <thead><tr><Th>{t('time')}</Th><Th>{t('user')}</Th><Th>{t('action')}</Th><Th className="hidden md:table-cell">{t('object')}</Th></tr></thead>
            <tbody className={q.isPlaceholderData ? 'opacity-60' : undefined}>
              {q.data.items.map((r) => (
                <tr key={r.id}>
                  <Td className="tabular text-sm whitespace-nowrap">{fmt.dateTime(r.createdAt, locale)}</Td>
                  <Td className="text-sm">{r.userName ?? t('system')}</Td>
                  <Td><code className="rounded bg-surface px-1.5 py-0.5 text-xs">{r.action}</code></Td>
                  <Td className="hidden text-xs text-muted md:table-cell">
                    {r.entityType === 'patient' && r.entityId ? <Link className="text-brand-700 hover:underline" href={`/app/patienten/${r.entityId}`}>{r.entityType}</Link> : r.entityType === 'appointment' && r.entityId ? <Link className="text-brand-700 hover:underline" href={`/app/termine/${r.entityId}`}>{r.entityType}</Link> : r.entityType}
                    {r.metadata && Object.keys(r.metadata).length > 0 && <span className="ml-1">{Object.entries(r.metadata).map(([k, v]) => `${k}=${String(v)}`).join(', ')}</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onChange={setPage} />
        </>
      )}
    </Card>
  );
}

interface RetentionRule { id: string; entity: string; keepDays: number; action: 'anonymize' | 'delete' }
interface DeletionRun { id: string; entity: string; action: string; affected: number; triggeredBy: string; ranAt: string }
interface DataRequest { id: string; kind: 'export' | 'erasure'; status: 'open' | 'done' | 'rejected'; note: string | null; requestedAt: string; completedAt: string | null; patientId: string; patientName: string }

export function PrivacyAdmin() {
  const t = useTranslations('admin');
  const locale = useLocale();
  const rules = useQuery({ queryKey: ['retention-rules'], queryFn: () => api<RetentionRule[]>('/retention-rules') });
  const runs = useQuery({ queryKey: ['deletion-runs'], queryFn: () => api<DeletionRun[]>('/deletion-runs') });
  const requests = useQuery({ queryKey: ['data-requests'], queryFn: () => api<DataRequest[]>('/data-requests') });
  const [edits, setEdits] = useState<Record<string, { keepDays: number; action: string }>>({});
  const [confirmRun, setConfirmRun] = useState(false);
  const saveRule = useAction((entity: string) => api(`/retention-rules/${entity}`, { method: 'PUT', body: edits[entity] }), { invalidate: [['retention-rules']] });
  const run = useAction(() => api('/retention/run', { method: 'POST' }), { success: t('runDone'), invalidate: [['deletion-runs']], onSuccess: () => setConfirmRun(false) });
  const close = useAction((p: { id: string; status: 'done' | 'rejected' }) => api(`/data-requests/${p.id}/close`, { method: 'POST', body: { status: p.status } }), { invalidate: [['data-requests']] });
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title={t('retention')} description={t('retentionLead')} action={<Button size="sm" variant="secondary" onClick={() => setConfirmRun(true)}><Play className="size-4" aria-hidden />{t('runNow')}</Button>} />
        {rules.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : (
          <ul className="divide-y divide-line">
            {rules.data?.map((r) => {
              const v = edits[r.entity] ?? { keepDays: r.keepDays, action: r.action };
              return (
                <li key={r.id} className="flex flex-wrap items-end gap-3 px-6 py-3">
                  <p className="w-48 font-medium">{t(`entity.${r.entity}` as 'entity.appointments')}</p>
                  <Field label={t('keepDays')}>{(p) => <Input {...p} type="number" min={1} max={3650} value={v.keepDays} onChange={(e) => setEdits({ ...edits, [r.entity]: { ...v, keepDays: Number(e.target.value) } })} className="w-28" />}</Field>
                  <Field label={t('afterwards')}>{(p) => <Select {...p} value={v.action} onChange={(e) => setEdits({ ...edits, [r.entity]: { ...v, action: e.target.value } })} className="w-40"><option value="anonymize">{t('anonymize')}</option><option value="delete">{t('delete')}</option></Select>}</Field>
                  <Button size="sm" disabled={!edits[r.entity]} onClick={() => saveRule.mutate(r.entity)}>{t('save')}</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title={t('requests')} description={t('requestsLead')} />
        {requests.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : requests.data?.length === 0 ? <EmptyState title={t('noRequests')} /> : (
          <Table caption={t('requests')}>
            <thead><tr><Th>{t('patient')}</Th><Th>{t('kind')}</Th><Th>{t('requested')}</Th><Th>{t('status')}</Th></tr></thead>
            <tbody>
              {requests.data?.map((r) => (
                <tr key={r.id}>
                  <Td><Link href={`/app/patienten/${r.patientId}`} className="font-semibold text-brand-700 hover:underline">{r.patientName}</Link>{r.note && <span className="block text-xs text-muted">{r.note}</span>}</Td>
                  <Td>{t(`req.${r.kind}`)}</Td>
                  <Td className="tabular text-sm">{fmt.date(r.requestedAt, locale)}<span className="block text-xs text-muted">{t('dueBy', { date: fmt.date(new Date(new Date(r.requestedAt).getTime() + 30 * 86400_000), locale) })}</span></Td>
                  <Td>
                    {r.status === 'open' ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => close.mutate({ id: r.id, status: 'done' })}>{t('markDone')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => close.mutate({ id: r.id, status: 'rejected' })}>{t('reject')}</Button>
                      </div>
                    ) : <Badge tone={r.status === 'done' ? 'green' : 'gray'}>{t(`rs.${r.status}`)}</Badge>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <div className="px-6 pt-1 pb-6"><Alert tone="info">{t('requestsHint')}</Alert></div>
      </Card>
      <Card>
        <CardHeader title={t('runs')} />
        {runs.isPending ? <div className="p-4"><LoadingState rows={2} /></div> : runs.data?.length === 0 ? <EmptyState title={t('noRuns')} /> : (
          <Table caption={t('runs')}>
            <thead><tr><Th>{t('time')}</Th><Th>{t('entityLabel')}</Th><Th>{t('actionLabel')}</Th><Th className="text-right">{t('affected')}</Th></tr></thead>
            <tbody>
              {runs.data?.map((r) => (
                <tr key={r.id}>
                  <Td className="tabular text-sm">{fmt.dateTime(r.ranAt, locale)} <span className="text-xs text-muted">({r.triggeredBy})</span></Td>
                  <Td>{t(`entity.${r.entity}` as 'entity.appointments')}</Td>
                  <Td>{r.action === 'delete' ? t('delete') : t('anonymize')}</Td>
                  <Td className="tabular text-right">{r.affected}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ConfirmDialog open={confirmRun} onClose={() => setConfirmRun(false)} onConfirm={() => run.mutate()} title={t('runTitle')} confirmLabel={t('runNow')} danger loading={run.isPending}>{t('runText')}</ConfirmDialog>
    </div>
  );
}

interface ConsentText { id: string; purpose: string; channel: string | null; version: number; body: string; bodyEn: string; isCurrent: boolean; createdAt: string }

export function ConsentTextsAdmin() {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const q = useQuery({ queryKey: ['consent-texts'], queryFn: () => api<ConsentText[]>('/consent-texts') });
  const [edit, setEdit] = useState<{ purpose: string; channel: string | null; body: string; bodyEn: string } | null>(null);
  const save = useAction(() => api('/consent-texts', { method: 'POST', body: { ...edit, channel: edit!.channel ?? undefined } }), { invalidate: [['consent-texts']], onSuccess: () => setEdit(null) });
  const current = q.data?.filter((c) => c.isCurrent) ?? [];
  return (
    <Card>
      <CardHeader title={t('consentTexts')} description={t('consentTextsLead')} />
      {q.isPending && <div className="p-4"><LoadingState /></div>}
      {q.isError && <ErrorState error={q.error} />}
      <ul className="divide-y divide-line">
        {current.map((c) => (
          <li key={c.id} className="px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{t(`purpose.${c.purpose}` as 'purpose.reminder')}{c.channel && ` · ${channelName(c.channel)}`} <Badge tone="blue">v{c.version}</Badge></p>
              <Button size="sm" variant="secondary" onClick={() => setEdit({ purpose: c.purpose, channel: c.channel, body: c.body, bodyEn: c.bodyEn })}>{t('newVersion')}</Button>
            </div>
            <p className="mt-2 text-sm text-muted">{locale === 'en' ? c.bodyEn : c.body}</p>
            <p className="mt-1 text-xs text-muted">{t('since', { date: fmt.date(c.createdAt, locale) })} · {t('olderVersions', { n: (q.data?.filter((x) => x.purpose === c.purpose && x.channel === c.channel).length ?? 1) - 1 })}</p>
          </li>
        ))}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} wide title={t('newVersion')} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!edit || edit.body.length < 20 || edit.bodyEn.length < 20}>{t('publish')}</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Alert tone="warning">{t('versionNote')}</Alert>
            <Field label={t('textDe')}>{(p) => <Textarea {...p} rows={5} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />}</Field>
            <Field label={t('textEn')}>{(p) => <Textarea {...p} rows={5} value={edit.bodyEn} onChange={(e) => setEdit({ ...edit, bodyEn: e.target.value })} />}</Field>
          </div>
        )}
      </Modal>
    </Card>
  );
}

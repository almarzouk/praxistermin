'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { RoleGate } from '@/components/staff-shell';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, Pagination, Select, Table, Tabs, Td, Textarea, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { channelName, fmt } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { Page } from '@/lib/types';

interface Notification {
  id: string;
  kind: string;
  channel: 'email' | 'sms';
  recipient: string;
  subject: string | null;
  body: string;
  status: 'queued' | 'sent' | 'skipped' | 'failed';
  skipReason: string | null;
  sentAt: string | null;
  createdAt: string;
}
interface Template { id: string; kind: string; channel: string; language: string; subject: string; body: string; updatedAt: string }
interface Rule { id: string; channel: 'email' | 'sms'; hoursBefore: number; isActive: boolean }

const statusTone = { queued: 'gray', sent: 'green', skipped: 'amber', failed: 'red' } as const;
const KINDS = ['confirm_request', 'booking_confirmation', 'reminder', 'change', 'cancellation', 'waitlist_offer', 'recall_invite'];

function Outbox() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<Notification | null>(null);
  const q = useQuery({ queryKey: ['notifications', page, status, kind], queryFn: () => api<Page<Notification>>('/notifications', { query: { page, pageSize: 25, status, kind } }), placeholderData: keepPreviousData });
  return (
    <Card>
      <div className="flex flex-wrap gap-3 px-6 pt-5 pb-2">
        <Select aria-label={t('filterStatus')} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="w-44">
          <option value="">{t('allStatus')}</option>
          {(['queued', 'sent', 'skipped', 'failed'] as const).map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </Select>
        <Select aria-label={t('filterKind')} value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} className="w-56">
          <option value="">{t('allKinds')}</option>
          {KINDS.map((k) => <option key={k} value={k}>{t(`kind.${k}` as 'kind.reminder')}</option>)}
        </Select>
        <p className="ml-auto self-center text-xs text-muted">{t('simulatedNote')}</p>
      </div>
      {q.isPending && <div className="p-4"><LoadingState /></div>}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data?.items.length === 0 && <EmptyState title={t('empty')} />}
      {!!q.data?.items.length && (
        <>
          <Table caption={t('outbox')}>
            <thead><tr><Th>{t('created')}</Th><Th>{t('kindLabel')}</Th><Th className="hidden sm:table-cell">{t('recipient')}</Th><Th>{t('statusLabel')}</Th></tr></thead>
            <tbody className={q.isPlaceholderData ? 'opacity-60' : undefined}>
              {q.data.items.map((n) => (
                <tr key={n.id} className="cursor-pointer hover:bg-surface" onClick={() => setOpen(n)}>
                  <Td className="tabular whitespace-nowrap">{fmt.dateTime(n.createdAt, locale)}<span className="block max-w-32 truncate text-xs text-muted sm:hidden">{n.recipient}</span></Td>
                  <Td><button className="text-left font-semibold text-brand-700 hover:underline" onClick={() => setOpen(n)}>{t(`kind.${n.kind}` as 'kind.reminder')}</button><span className="block text-xs text-muted">{channelName(n.channel)}</span></Td>
                  <Td className="hidden text-sm sm:table-cell">{n.recipient}</Td>
                  <Td><Badge tone={statusTone[n.status]}>{t(`status.${n.status}`)}</Badge>{n.skipReason && n.skipReason !== 'simulated' && <span className="block text-xs text-muted">{t.has(`skip.${n.skipReason}` as 'skip.no_consent') ? t(`skip.${n.skipReason}` as 'skip.no_consent') : n.skipReason}</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onChange={setPage} />
        </>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? t(`kind.${open.kind}` as 'kind.reminder') : ''}>
        {open && (
          <div className="space-y-3 text-sm">
            <p className="text-muted">{t('to')}: {open.recipient} · {channelName(open.channel)} · {fmt.dateTime(open.createdAt, locale)}</p>
            {open.subject && <p className="font-semibold">{open.subject}</p>}
            <p className="rounded-lg bg-surface p-3 whitespace-pre-line">{open.body}</p>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Rules() {
  const t = useTranslations('notifications');
  const q = useQuery({ queryKey: ['reminder-rules'], queryFn: () => api<Rule[]>('/reminder-rules') });
  const [v, setV] = useState({ channel: 'email', hoursBefore: 24 });
  const inv = [['reminder-rules']];
  const add = useAction(() => api('/reminder-rules', { method: 'POST', body: v }), { invalidate: inv });
  const patch = useAction((p: { id: string; isActive: boolean }) => api(`/reminder-rules/${p.id}`, { method: 'PATCH', body: { isActive: p.isActive } }), { invalidate: inv });
  const del = useAction((id: string) => api(`/reminder-rules/${id}`, { method: 'DELETE' }), { invalidate: inv });
  return (
    <Card>
      <CardHeader title={t('rules')} description={t('rulesLead')} />
      {q.isPending && <div className="p-4"><LoadingState rows={2} /></div>}
      {q.isError && <ErrorState error={q.error} />}
      <ul className="divide-y divide-line">
        {q.data?.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-4 px-6 py-3">
            <Checkbox label={t('ruleLabel', { hours: r.hoursBefore, channel: channelName(r.channel) })} checked={r.isActive} onChange={(e) => patch.mutate({ id: r.id, isActive: e.target.checked })} />
            <Button size="sm" variant="ghost" onClick={() => del.mutate(r.id)} aria-label={t('deleteRule')}><Trash2 className="size-4" aria-hidden /></Button>
          </li>
        ))}
      </ul>
      <form className="flex flex-wrap items-end gap-3 border-t border-line px-6 pt-5 pb-6" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <Field label={t('channel')}>{(p) => <Select {...p} value={v.channel} onChange={(e) => setV({ ...v, channel: e.target.value })} className="w-32"><option value="email">E-Mail</option><option value="sms">SMS</option></Select>}</Field>
        <Field label={t('hoursBefore')}>{(p) => <Input {...p} type="number" min={1} max={168} value={v.hoursBefore} onChange={(e) => setV({ ...v, hoursBefore: Number(e.target.value) })} className="w-32" />}</Field>
        <Button type="submit" loading={add.isPending}><Plus className="size-4" aria-hidden />{t('addRule')}</Button>
      </form>
      <div className="px-6 pb-5"><Alert tone="info">{t('consentNote')}</Alert></div>
    </Card>
  );
}

function Templates() {
  const t = useTranslations('notifications');
  const tc = useTranslations('common');
  const q = useQuery({ queryKey: ['templates'], queryFn: () => api<{ templates: Template[] }>('/notification-templates') });
  const [edit, setEdit] = useState<Template | null>(null);
  const save = useAction(() => api(`/notification-templates/${edit!.id}`, { method: 'PUT', body: { subject: edit!.subject, body: edit!.body } }), { invalidate: [['templates']], onSuccess: () => setEdit(null) });
  return (
    <Card>
      <CardHeader title={t('templates')} description={t('templatesLead')} />
      {q.isPending && <div className="p-4"><LoadingState /></div>}
      {q.isError && <ErrorState error={q.error} />}
      <ul className="divide-y divide-line">
        {q.data?.templates.map((tpl) => (
          <li key={tpl.id} className="flex items-center justify-between gap-4 px-6 py-3">
            <div className="min-w-0">
              <p className="font-medium">{t(`kind.${tpl.kind}` as 'kind.reminder')} <Badge>{channelName(tpl.channel)}</Badge> <Badge tone="blue">{tpl.language.toUpperCase()}</Badge></p>
              <p className="truncate text-sm text-muted">{tpl.subject}</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setEdit(tpl)}>{t('edit')}</Button>
          </li>
        ))}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} wide title={edit ? t(`kind.${edit.kind}` as 'kind.reminder') : ''} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tc('cancel')}</Button><Button onClick={() => save.mutate()} loading={save.isPending}>{tc('save')}</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Field label={t('subject')}>{(p) => <Input {...p} value={edit.subject} maxLength={200} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} />}</Field>
            <Field label={t('body')} hint={t('placeholders', { list: '{{patientName}} {{practiceName}} {{date}} {{time}} {{address}} {{phone}} {{link}}' })}>{(p) => <Textarea {...p} rows={10} value={edit.body} maxLength={2000} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />}</Field>
            <Alert tone="warning">{t('templateRule')}</Alert>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Communication() {
  const t = useTranslations('notifications');
  const me = useMe();
  const admin = can.manageSettings(me.data?.role);
  const [tab, setTab] = useState<'outbox' | 'rules' | 'templates'>('outbox');
  return (
    <>
      <PageHeader title={t('title')} description={t('lead')} />
      {admin && (
        <div className="mb-4">
          <Tabs label={t('title')} value={tab} onChange={setTab} items={[{ value: 'outbox', label: t('outbox') }, { value: 'rules', label: t('rules') }, { value: 'templates', label: t('templates') }]} />
        </div>
      )}
      {tab === 'outbox' && <Outbox />}
      {tab === 'rules' && admin && <Rules />}
      {tab === 'templates' && admin && <Templates />}
    </>
  );
}

export default function Page() {
  return <RoleGate roles={['admin', 'mfa']}><Communication /></RoleGate>;
}

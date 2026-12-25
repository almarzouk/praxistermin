'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, Download, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { PatientForm } from '@/components/patient-form';
import { VisitStrip } from '@/components/tracks';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, ConfirmDialog, ErrorState, Field, LinkButton, LoadingState, PageHeader, StatusBadge, Textarea, useProblemMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { age, fmt } from '@/lib/format';
import { drName, useAction, usePractitioners } from '@/lib/hooks';
import { can, useMe } from '@/lib/session';
import type { AppointmentStatus, Insurance } from '@/lib/types';

interface PatientDetail {
  id: string;
  patientNumber: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  insuranceType: Insurance;
  lastVisitAt: string | null;
  mergedIntoId: string | null;
  anonymizedAt: string | null;
  createdAt: string;
  contacts: { id: string; kind: 'email' | 'mobile'; value: string }[];
  consents: { id: string; purpose: string; channel: string; grantedAt: string; withdrawnAt: string | null; source: string; version: number }[];
  notes: { id: string; body: string; createdAt: string; author: string | null }[];
  appointments: { id: string; startsAt: string; status: AppointmentStatus; source: string; typeName: string; practitionerId: string }[];
}

export default function PatientPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations('patient');
  const ti = useTranslations('public.insurance');
  const locale = useLocale();
  const router = useRouter();
  const me = useMe();
  const toast = useToast();
  const msg = useProblemMessage();
  const docs = usePractitioners();
  const q = useQuery({ queryKey: ['patient', id], queryFn: () => api<PatientDetail>(`/patients/${id}`) });
  const inv = [['patient', id], ['patients']];
  const [note, setNote] = useState('');
  const [eraseOpen, setEraseOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const update = useAction((v: Record<string, unknown>) => api(`/patients/${id}`, { method: 'PATCH', body: v }), { invalidate: inv, onSuccess: () => setEditing(false) });
  const consent = useAction((b: { purpose: string; channel: string; granted: boolean }) => api(`/patients/${id}/consents`, { method: 'POST', body: b }), { success: t('consentSaved'), invalidate: inv });
  // Optimistic consent state: the checkbox flips at once and reverts if the API refuses.
  const [override, setOverride] = useState<Record<string, boolean>>({});
  const toggleConsent = (purpose: string, channel: string, granted: boolean) => {
    setOverride((o) => ({ ...o, [purpose + channel]: granted }));
    consent.mutate({ purpose, channel, granted }, { onError: () => setOverride((o) => { const n = { ...o }; delete n[purpose + channel]; return n; }) });
  };
  const addNote = useAction(() => api(`/patients/${id}/notes`, { method: 'POST', body: { body: note } }), { success: t('noteSaved'), invalidate: inv, onSuccess: () => setNote('') });
  const erase = useAction(() => api<{ cancelledAppointments: number }>(`/patients/${id}/erase`, { method: 'POST' }), {
    success: t('erased'),
    invalidate: inv,
    onSuccess: () => { setEraseOpen(false); router.push('/app/patienten'); },
  });

  async function exportData() {
    try {
      const data = await api(`/patients/${id}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `auskunft-${q.data?.patientNumber ?? id}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast(msg(e), 'error');
    }
  }

  if (q.isPending) return <LoadingState />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const p = q.data;
  const writable = can.book(me.data?.role);
  const admin = can.privacy(me.data?.role);
  const active = (purpose: string, channel: string) => p.consents.some((c) => c.purpose === purpose && c.channel === channel && !c.withdrawnAt);
  const email = p.contacts.find((c) => c.kind === 'email')?.value ?? '';
  const mobile = p.contacts.find((c) => c.kind === 'mobile')?.value ?? '';
  const names = Object.fromEntries((docs.data ?? []).map((d) => [d.id, drName(d)]));

  return (
    <>
      <PageHeader
        back={{ href: '/app/patienten', label: t('back') }}
        title={p.anonymizedAt ? t('anonymized') : `${p.lastName}, ${p.firstName}`}
        description={`${p.patientNumber} · ${fmt.birth(p.birthDate)} (${t('years', { n: age(p.birthDate) })}) · ${ti(p.insuranceType)}`}
        actions={
          <>
            {writable && !p.anonymizedAt && <LinkButton href="/app/termine/neu"><CalendarPlus className="size-4" aria-hidden />{t('book')}</LinkButton>}
            {admin && <Button variant="secondary" onClick={exportData}><Download className="size-4" aria-hidden />{t('export')}</Button>}
            {admin && !p.anonymizedAt && <Button variant="danger" onClick={() => setEraseOpen(true)}><Trash2 className="size-4" aria-hidden />{t('erase')}</Button>}
          </>
        }
      />
      {p.mergedIntoId && <div className="mb-4"><Alert tone="info">{t('merged')} <Link className="underline" href={`/app/patienten/${p.mergedIntoId}`}>{t('openMerged')}</Link></Alert></div>}
      <div className="mt-2 mb-8"><VisitStrip visits={p.appointments} /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('masterData')} action={writable && !p.anonymizedAt && !editing && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>{t('edit')}</Button>} />
          <div className="px-6 pt-1 pb-6">
            <PatientForm
              key={String(editing)}
              disabled={!editing}
              defaults={{ firstName: p.firstName, lastName: p.lastName, birthDate: p.birthDate, insuranceType: p.insuranceType, email, mobile }}
              onSubmit={(v) => update.mutate({ ...v, email: v.email || null, mobile: v.mobile || null })}
              submitting={update.isPending}
              submitLabel={t('save')}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('consents')} description={t('consentsLead')} />
          <div className="space-y-3 px-6 pt-1 pb-6">
            {([['reminder', 'email'], ['reminder', 'sms'], ['recall', 'email'], ['recall', 'sms']] as const).map(([pu, ch]) => (
              <Checkbox key={pu + ch} label={t(`consent.${pu}_${ch}`)} checked={override[pu + ch] ?? active(pu, ch)} disabled={!writable || consent.isPending || !!p.anonymizedAt} onChange={(e) => toggleConsent(pu, ch, e.target.checked)} />
            ))}
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-semibold">{t('consentHistory')}</summary>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {p.consents.map((c) => (
                  <li key={c.id}>
                    {t(`consent.${c.purpose}_${c.channel}` as 'consent.reminder_email')} · v{c.version} · {t('granted')} {fmt.dateTime(c.grantedAt, locale)} ({t(`src.${c.source}` as 'src.online')})
                    {c.withdrawnAt && <> · <span className="text-danger">{t('withdrawn')} {fmt.dateTime(c.withdrawnAt, locale)}</span></>}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </Card>
        <Card>
          <CardHeader title={t('appointments')} />
          {p.appointments.length === 0 ? <p className="px-6 pb-6 text-[0.9375rem] text-muted">{t('noAppointments')}</p> : (
            <ul className="mx-3 mb-3 grid max-h-[26rem] gap-0.5 overflow-y-auto">
              {p.appointments.map((a) => (
                <li key={a.id}>
                  <Link href={`/app/termine/${a.id}`} className="flex items-center justify-between gap-3 rounded-3xl px-3 py-2.5 text-[0.9375rem] transition-colors hover:bg-surface focus-visible:outline-offset-[-3px]">
                    <span className="min-w-0"><span className="tabular font-semibold">{fmt.dateTime(a.startsAt, locale)}</span> {a.typeName}<span className="block text-sm text-muted">{names[a.practitionerId]}</span></span>
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={t('notes')} description={t('notesLead')} />
          <div className="px-6 pt-1 pb-6">
            {writable && !p.anonymizedAt && (
              <form className="mb-4 space-y-2" onSubmit={(e) => { e.preventDefault(); addNote.mutate(); }}>
                <Field label={t('newNote')}>{(f) => <Textarea {...f} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />}</Field>
                <div className="flex justify-end"><Button size="sm" type="submit" disabled={!note.trim()} loading={addNote.isPending}>{t('addNote')}</Button></div>
              </form>
            )}
            {p.notes.length === 0 ? <p className="text-[0.9375rem] text-muted">{t('noNotes')}</p> : (
              <ul className="space-y-3">
                {p.notes.map((n) => (
                  <li key={n.id} className="rounded-lg bg-surface px-4.5 py-3.5 text-[0.9375rem]">
                    <p className="whitespace-pre-line">{n.body}</p>
                    <p className="mt-1 text-sm text-muted">{n.author ?? '–'} · {fmt.dateTime(n.createdAt, locale)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
      <ConfirmDialog open={eraseOpen} onClose={() => setEraseOpen(false)} onConfirm={() => erase.mutate()} title={t('eraseTitle')} confirmLabel={t('eraseConfirm')} danger loading={erase.isPending}>
        <p>{t('eraseText')}</p>
        <p className="mt-2"><Badge tone="red">{t('irreversible')}</Badge></p>
      </ConfirmDialog>
    </>
  );
}

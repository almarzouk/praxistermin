'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CalendarPlus, MapPin, Stethoscope } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { DemoMailbox } from '@/components/demo-mailbox';
import { SlotPicker } from '@/components/slot-picker';
import { PublicPage, PublicState } from '@/components/public-page';
import { DayStrip } from '@/components/tracks';
import { Alert, Button, Card, CardHeader, Checkbox, ConfirmDialog, ErrorState, Field, Input, LoadingState, Modal, StatusBadge, Textarea, useProblemMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import type { AppointmentStatus, DemoMessage, Slot } from '@/lib/types';

interface View {
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  appointmentType: { id: string; name: string; nameEn: string; durationMinutes: number };
  practitioner: { id: string; name: string };
  location: { name: string; street: string; zip: string; city: string };
  practice: { name: string; phone: string | null };
  cancelDeadline: string;
  canCancel: boolean;
  canReschedule: boolean;
  canCheckIn: boolean;
  consents: { purpose: 'reminder' | 'recall'; channel: 'email' | 'sms' }[];
  queue: { callNumber: number; status: string } | null;
}

export default function ManagePage() {
  const { slug, token } = useParams<{ slug: string; token: string }>();
  const t = useTranslations('manage');
  const locale = useLocale();
  const qc = useQueryClient();
  const toast = useToast();
  const msg = useProblemMessage();
  const base = `/public/practices/${slug}/appointments/${token}`;
  const q = useQuery({ queryKey: ['manage', slug, token], queryFn: () => api<View>(base) });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  // Optimistic consent state so the checkbox reacts at once; reverted on error.
  const [consentOverride, setConsentOverride] = useState<Record<string, boolean>>({});
  const [moveOpen, setMoveOpen] = useState(false);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [code, setCode] = useState('');
  const [mail, setMail] = useState<DemoMessage | undefined>();
  const refresh = () => qc.invalidateQueries({ queryKey: ['manage', slug, token] });

  const cancel = useMutation({
    mutationFn: () => api<{ demoMessage?: DemoMessage }>(`${base}/cancel`, { method: 'POST', body: { reason: reason || undefined } }),
    onSuccess: (r) => { setCancelOpen(false); setMail(r.demoMessage); toast(t('cancelled')); refresh(); },
    onError: (e) => toast(msg(e), 'error'),
  });
  const move = useMutation({
    mutationFn: () => api<{ demoMessage?: DemoMessage }>(`${base}/reschedule`, { method: 'POST', body: { start: slot!.start, practitionerId: slot!.practitionerId } }),
    onSuccess: (r) => { setMoveOpen(false); setSlot(null); setMail(r.demoMessage); toast(t('moved')); refresh(); },
    onError: (e) => toast(msg(e), 'error'),
  });
  const consent = useMutation({
    mutationFn: (b: { purpose: string; channel: string; granted: boolean }) => api(`${base}/consents`, { method: 'POST', body: b }),
    onMutate: (b) => setConsentOverride((o) => ({ ...o, [`${b.purpose}_${b.channel}`]: b.granted })),
    onSuccess: () => { toast(t('consentSaved')); refresh(); },
    onError: (e, b) => {
      setConsentOverride((o) => { const n = { ...o }; delete n[`${b.purpose}_${b.channel}`]; return n; });
      toast(msg(e), 'error');
    },
  });
  const checkIn = useMutation({
    mutationFn: () => api<{ callNumber: number }>(`${base}/check-in`, { method: 'POST', body: { code: code.trim().toUpperCase() } }),
    onSuccess: () => refresh(),
  });

  if (q.isPending) return <PublicState><LoadingState /></PublicState>;
  if (q.isError) return <PublicState><ErrorState error={q.error} retry={() => q.refetch()} /></PublicState>;
  const v = q.data;
  const has = (purpose: string, channel: string) => v.consents.some((c) => c.purpose === purpose && c.channel === channel);

  return (
    <PublicPage practice={{ name: v.practice.name, href: `/p/${slug}` }} title={t('title')} aside={<p className="mt-5"><StatusBadge status={v.status} /></p>}>
      <Card className="p-6 sm:p-9">
        <DayStrip startsAt={v.startsAt} endsAt={v.endsAt} />
        <dl className="mt-8 grid gap-x-6 gap-y-6 sm:grid-cols-2">
          <div className="flex gap-3">
            <CalendarClock className="mt-0.5 size-5 text-brand-600" aria-hidden />
            <div>
              <dt className="text-sm text-muted">{t('when')}</dt>
              <dd className="text-lg leading-tight font-bold tracking-[-0.02em]">{fmt.dateLong(v.startsAt, locale)}</dd>
              <dd className="mt-0.5 text-[0.9375rem]">{fmt.time(v.startsAt)} – {fmt.time(v.endsAt)}</dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Stethoscope className="mt-0.5 size-5 text-brand-600" aria-hidden />
            <div>
              <dt className="text-sm text-muted">{t('what')}</dt>
              <dd className="text-lg leading-tight font-bold tracking-[-0.02em]">{locale === 'en' ? v.appointmentType.nameEn : v.appointmentType.name}</dd>
              <dd className="mt-0.5 text-[0.9375rem]">{v.practitioner.name}</dd>
            </div>
          </div>
          <div className="flex gap-3">
            <MapPin className="mt-0.5 size-5 text-brand-600" aria-hidden />
            <div>
              <dt className="text-sm text-muted">{t('where')}</dt>
              <dd className="text-lg leading-tight font-bold tracking-[-0.02em]">{v.location.name}</dd>
              <dd className="mt-0.5 text-[0.9375rem]">{v.location.street}, {v.location.zip} {v.location.city}</dd>
            </div>
          </div>
        </dl>
        <div className="mt-8 flex flex-wrap gap-2">
          <a href={`/api/v1${base}/calendar.ics`} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-brand-600">
            <CalendarPlus className="size-4" aria-hidden />
            {t('addToCalendar')}
          </a>
          {v.canReschedule && <Button variant="secondary" onClick={() => setMoveOpen(true)}>{t('reschedule')}</Button>}
          {v.canCancel && <Button variant="danger" onClick={() => setCancelOpen(true)}>{t('cancel')}</Button>}
        </div>
        {!v.canCancel && ['pending', 'confirmed'].includes(v.status) && (
          <p className="mt-3 text-sm text-muted">{t('deadlinePassed', { phone: v.practice.phone ?? '' })}</p>
        )}
        {v.canCancel && <p className="mt-3 text-xs text-muted">{t('deadline', { date: fmt.dateTime(v.cancelDeadline, locale) })}</p>}
      </Card>

      {(v.canCheckIn || v.queue) && (
        <Card className="mt-6">
          <CardHeader title={t('checkInTitle')} description={t('checkInLead')} />
          <div className="px-6 pb-6">
            {v.queue ? (
              <div className="rounded-3xl bg-brand-300 px-6 py-7 text-center">
                <p className="font-semibold">{t('yourNumber')}</p>
                <p className="tabular text-8xl leading-none font-bold tracking-[-0.05em]">{v.queue.callNumber}</p>
                <p className="mt-3 font-semibold">{t(`queue.${v.queue.status}` as 'queue.waiting')}</p>
              </div>
            ) : (
              <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); checkIn.mutate(); }}>
                <Field label={t('code')} hint={t('codeHint')} error={checkIn.isError ? msg(checkIn.error) : undefined} className="w-56">
                  {(p) => <Input {...p} value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} className="font-bold tracking-widest uppercase" autoComplete="off" />}
                </Field>
                <Button type="submit" loading={checkIn.isPending} disabled={code.trim().length !== 6}>{t('checkIn')}</Button>
              </form>
            )}
          </div>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader title={t('consentsTitle')} description={t('consentsLead')} />
        <div className="space-y-3 px-6 pb-6">
          {([['reminder', 'email'], ['reminder', 'sms'], ['recall', 'email']] as const).map(([p, c]) => (
            <Checkbox
              key={p + c}
              label={t(`consent.${p}_${c}`)}
              checked={consentOverride[`${p}_${c}`] ?? has(p, c)}
              disabled={consent.isPending}
              onChange={(e) => consent.mutate({ purpose: p, channel: c, granted: e.target.checked })}
            />
          ))}
        </div>
      </Card>

      <DemoMailbox message={mail} />

      <ConfirmDialog open={cancelOpen} onClose={() => setCancelOpen(false)} onConfirm={() => cancel.mutate()} title={t('cancelTitle')} confirmLabel={t('cancelConfirm')} danger loading={cancel.isPending}>
        <p className="mb-3">{t('cancelText')}</p>
        <Field label={t('reason')}>{(p) => <Textarea {...p} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field>
      </ConfirmDialog>

      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title={t('rescheduleTitle')}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setMoveOpen(false)}>{t('close')}</Button>
            <Button onClick={() => move.mutate()} disabled={!slot} loading={move.isPending}>{t('rescheduleConfirm')}</Button>
          </>
        }
      >
        {move.isError && <div className="mb-3"><Alert tone="danger">{msg(move.error)}</Alert></div>}
        <SlotPicker queryKey={['manage-slots', token]} fetchSlots={(from, to) => api<Slot[]>(`${base}/slots`, { query: { from, to } })} value={slot} onChange={setSlot} />
      </Modal>
    </PublicPage>
  );
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { Card, CardHeader, EmptyState, ErrorState, LinkButton, LoadingState, PageHeader, Stat, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import { can, useMe } from '@/lib/session';
import type { AppointmentStatus } from '@/lib/types';

interface Dashboard {
  today: { total: number; confirmed: number; cancelled: number };
  pendingConfirmations: number;
  waitlist: number;
  onlineBookingsLast7Days: number;
  next: { id: string; startsAt: string; status: AppointmentStatus; patientName: string; typeName: string; practitionerName: string }[];
}

export default function DashboardPage() {
  const t = useTranslations('dashboard');
  const locale = useLocale();
  const me = useMe();
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/dashboard'), refetchInterval: 60_000 });
  return (
    <>
      <PageHeader
        title={t('greeting', { name: me.data?.firstName ?? '' })}
        description={fmt.dateLong(new Date(), locale)}
        actions={can.book(me.data?.role) && <LinkButton href="/app/termine/neu"><CalendarPlus className="size-4" aria-hidden />{t('newAppointment')}</LinkButton>}
      />
      {q.isPending && <LoadingState />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t('today')} value={q.data.today.total} hint={t('todayHint', { cancelled: q.data.today.cancelled })} />
            <Stat label={t('pending')} value={q.data.pendingConfirmations} hint={t('pendingHint')} />
            <Stat label={t('waitlist')} value={q.data.waitlist} hint={t('waitlistHint')} />
            <Stat label={t('online')} value={q.data.onlineBookingsLast7Days} hint={t('onlineHint')} />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Card>
              <CardHeader title={t('next')} action={<Link href="/app/kalender" className="text-sm font-medium text-brand-700 hover:underline">{t('toCalendar')}</Link>} />
              {q.data.next.length === 0 ? (
                <EmptyState title={t('nothingNext')} />
              ) : (
                <ul>
                  {q.data.next.map((a) => (
                    <li key={a.id} className="border-b border-line last:border-0">
                      <Link href={`/app/termine/${a.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-surface">
                        <span className="tabular w-14 text-sm font-semibold">{fmt.time(a.startsAt)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{a.patientName}</span>
                          <span className="block truncate text-xs text-muted">{a.typeName} · {a.practitionerName}</span>
                        </span>
                        <StatusBadge status={a.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title={t('shortcuts')} />
              <ul className="p-2">
                {[
                  { href: '/app/wartezimmer', label: t('goWaitingRoom') },
                  { href: '/app/patienten', label: t('goPatients') },
                  ...(can.book(me.data?.role) ? [{ href: '/app/warteliste', label: t('goWaitlist') }, { href: '/app/kommunikation', label: t('goOutbox') }] : []),
                  ...(can.reports(me.data?.role) ? [{ href: '/app/berichte', label: t('goReports') }] : []),
                ].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface">
                      {l.label}
                      <ArrowRight className="size-4 text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

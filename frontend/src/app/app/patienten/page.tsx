'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Badge, Card, EmptyState, ErrorState, Input, LinkButton, LoadingState, PageHeader, Pagination, Table, Td, Th } from '@/components/ui';
import { api } from '@/lib/api';
import { age, fmt } from '@/lib/format';
import { can, useMe } from '@/lib/session';
import type { Page, PatientRow } from '@/lib/types';

export default function PatientsPage() {
  const t = useTranslations('patients');
  const ti = useTranslations('public.insurance');
  const locale = useLocale();
  const me = useMe();
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const h = setTimeout(() => { setQ(term.trim()); setPage(1); }, 300);
    return () => clearTimeout(h);
  }, [term]);
  const list = useQuery({ queryKey: ['patients', q, page], queryFn: () => api<Page<PatientRow>>('/patients', { query: { q, page, pageSize: 25 } }), placeholderData: keepPreviousData });

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('lead')}
        actions={can.book(me.data?.role) && (
          <>
            <LinkButton variant="secondary" href="/app/patienten/duplikate">{t('duplicates')}</LinkButton>
            <LinkButton href="/app/patienten/neu"><UserPlus className="size-4" aria-hidden />{t('new')}</LinkButton>
          </>
        )}
      />
      <Card>
        <div className="p-4 pb-2 sm:p-5 sm:pb-2">
          <label htmlFor="patient-search" className="sr-only">{t('search')}</label>
          <div className="relative max-w-xl">
            <Search className="pointer-events-none absolute top-1/2 left-4.5 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <Input id="patient-search" type="search" className="h-13 pl-12 text-base" placeholder={t('searchPlaceholder')} value={term} onChange={(e) => setTerm(e.target.value)} />
          </div>
        </div>
        {list.isPending && <div className="p-4"><LoadingState /></div>}
        {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
        {list.data && list.data.items.length === 0 && <EmptyState title={t('empty')} description={q ? t('emptySearch') : undefined} />}
        {list.data && list.data.items.length > 0 && (
          <>
            <Table caption={t('title')}>
              <thead>
                <tr>
                  <Th>{t('name')}</Th>
                  <Th>{t('birthDate')}</Th>
                  <Th className="hidden sm:table-cell">{t('insurance')}</Th>
                  <Th className="hidden md:table-cell">{t('contact')}</Th>
                  <Th className="hidden lg:table-cell">{t('lastVisit')}</Th>
                  <Th className="hidden lg:table-cell">{t('nextAppointment')}</Th>
                </tr>
              </thead>
              <tbody className={list.isPlaceholderData ? 'opacity-60' : undefined}>
                {list.data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-surface">
                    <Td>
                      <Link href={`/app/patienten/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.lastName}, {p.firstName}</Link>
                      <span className="block text-xs text-muted">{p.patientNumber}</span>
                    </Td>
                    <Td className="tabular">{fmt.birth(p.birthDate)} <span className="text-xs text-muted">({age(p.birthDate)})</span></Td>
                    <Td className="hidden sm:table-cell"><Badge tone={p.insuranceType === 'pkv' ? 'purple' : p.insuranceType === 'selbst' ? 'amber' : 'gray'}>{ti(p.insuranceType)}</Badge></Td>
                    <Td className="hidden text-xs text-muted md:table-cell">{p.email ?? '–'}<br />{p.mobile ?? ''}</Td>
                    <Td className="tabular hidden lg:table-cell">{p.lastVisitAt ? fmt.date(p.lastVisitAt, locale) : '–'}</Td>
                    <Td className="tabular hidden lg:table-cell">{p.nextAppointment ? fmt.dateTime(p.nextAppointment, locale) : '–'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

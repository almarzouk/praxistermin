'use client';

import { useQuery } from '@tanstack/react-query';
import { BellRing, CalendarCheck2, ChevronRight, MapPin, MonitorSmartphone, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { DEMO } from '@/components/chrome';
import { DEMO_PASSWORD, DemoLogins } from '@/components/demo-logins';
import { Card, ErrorState, LoadingState } from '@/components/ui';
import { api } from '@/lib/api';

interface PublicPractice {
  slug: string;
  name: string;
  specialty: string;
  city: string;
  street: string;
  zip: string;
}

export default function Home() {
  const t = useTranslations('home');
  const practices = useQuery({ queryKey: ['public-practices'], queryFn: () => api<PublicPractice[]>('/public/practices') });
  const features = [
    { icon: CalendarCheck2, key: 'booking' },
    { icon: MonitorSmartphone, key: 'waitingRoom' },
    { icon: BellRing, key: 'reminders' },
    { icon: Users, key: 'recall' },
    { icon: ShieldCheck, key: 'privacy' },
  ] as const;

  return (
    <>
      <section className="bg-gradient-to-b from-brand-50 to-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-[1.2fr_1fr] lg:py-20">
          <div>
            <p className="mb-3 text-sm font-semibold tracking-wide text-brand-700 uppercase">{t('eyebrow')}</p>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{t('title')}</h1>
            <p className="mt-5 max-w-xl text-lg text-muted">{t('lead')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#praxen" className="inline-flex h-12 items-center rounded-lg bg-brand-600 px-6 font-medium text-white shadow-sm hover:bg-brand-700">
                {t('ctaBook')}
              </a>
              <Link href="/login" className="inline-flex h-12 items-center rounded-lg border border-line bg-white px-6 font-medium hover:bg-surface">
                {t('ctaStaff')}
              </Link>
            </div>
          </div>
          {DEMO && (
            <Card className="p-6">
              <h2 className="text-lg font-semibold">{t('demoTitle')}</h2>
              <p className="mt-1 mb-4 text-sm text-muted">{t('demoText', { password: DEMO_PASSWORD })}</p>
              <DemoLogins compact />
            </Card>
          )}
        </div>
      </section>

      <section id="praxen" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-14" aria-labelledby="praxen-title">
        <h2 id="praxen-title" className="text-2xl font-semibold tracking-tight">{t('practicesTitle')}</h2>
        <p className="mt-1 text-muted">{t('practicesLead')}</p>
        <div className="mt-6">
          {practices.isPending && <LoadingState rows={2} />}
          {practices.isError && <ErrorState error={practices.error} retry={() => practices.refetch()} />}
          {practices.data && (
            <ul className="grid gap-4 md:grid-cols-2">
              {practices.data.map((p) => (
                <li key={p.slug}>
                  <Link href={`/p/${p.slug}`} className="group block rounded-card border border-line bg-white p-6 shadow-sm transition hover:border-brand-500 hover:shadow-md">
                    <p className="text-sm font-medium text-brand-700">{p.specialty}</p>
                    <h3 className="mt-1 text-lg font-semibold">{p.name}</h3>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted">
                      <MapPin className="size-4" aria-hidden />
                      {p.street}, {p.zip} {p.city}
                    </p>
                    <p className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                      {t('bookHere')}
                      <ChevronRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="border-y border-line bg-white" aria-labelledby="features-title">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 id="features-title" className="text-2xl font-semibold tracking-tight">{t('featuresTitle')}</h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {features.map(({ icon: Icon, key }) => (
              <li key={key}>
                <span className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-3 font-semibold">{t(`features.${key}.title`)}</h3>
                <p className="mt-1 text-sm text-muted">{t(`features.${key}.text`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

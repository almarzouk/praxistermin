'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { WIDTH } from '@/lib/layout';
import { Hero } from '@/components/landing/hero';
import { OfferSample } from '@/components/landing/offer-sample';
import { ScreenSample } from '@/components/landing/screen-sample';
import { SlotsSample } from '@/components/landing/slots-sample';
import { cx, ErrorState, LoadingState } from '@/components/ui';
import { api } from '@/lib/api';

interface PublicPractice { slug: string; name: string; specialty: string; city: string; street: string; zip: string }

const FACTS = ['consent', 'neutral', 'separate', 'log'] as const;
const H2 = 'text-[clamp(2.125rem,1.4rem+2.6vw,3.5rem)] leading-none font-bold tracking-[-0.045em]';

export default function Home() {
  const t = useTranslations('home');
  const practices = useQuery({ queryKey: ['public-practices'], queryFn: () => api<PublicPractice[]>('/public/practices') });

  return (
    <>
      <Hero />

      <section className={cx(WIDTH, 'mt-24 sm:mt-32')} aria-labelledby="regeln">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h2 id="regeln" className={H2}>{t('rulesTitle')}</h2>
          <p className="max-w-md text-[1.0625rem] text-muted">{t('rulesLead')}</p>
        </div>
        <div className="grid gap-6">
          <SlotsSample />
          <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <OfferSample />
            <ScreenSample />
          </div>
        </div>
      </section>

      <section id="praxen" className={cx(WIDTH, 'mt-24 scroll-mt-8 sm:mt-32')} aria-labelledby="praxen-title">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-3">
          <h2 id="praxen-title" className={H2}>{t('practicesTitle')}</h2>
          <p className="max-w-md text-[1.0625rem] text-muted">{t('practicesLead')}</p>
        </div>
        {practices.isPending && <LoadingState rows={2} />}
        {practices.isError && <ErrorState error={practices.error} retry={() => practices.refetch()} />}
        <ul className="grid gap-3">
          {practices.data?.map((p) => (
            <li key={p.slug}>
              <Link href={`/p/${p.slug}`} className="group flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[2.75rem] bg-white py-5 pr-5 pl-8 transition-colors hover:bg-brand-100 md:rounded-full md:py-4 md:pr-4 md:pl-10">
                <span className="min-w-0 flex-1 basis-72">
                  <span className="block text-[clamp(1.375rem,1.1rem+1vw,2rem)] leading-tight font-bold tracking-[-0.035em]">{p.name}</span>
                  <span className="mt-1 block text-muted">{p.specialty}, {p.street}, {p.zip} {p.city}</span>
                </span>
                <span className="inline-flex h-16 items-center rounded-full bg-ink px-8 text-lg font-semibold text-white transition-colors group-hover:bg-brand-600">{t('bookHere')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={cx(WIDTH, 'mt-24 sm:mt-32')} aria-labelledby="daten">
        <h2 id="daten" className={H2}>{t('factsTitle')}</h2>
        <dl className="mt-9 grid gap-x-12 gap-y-8 sm:grid-cols-2">
          {FACTS.map((key) => (
            <div key={key} className="max-w-xl">
              <dt className="text-xl font-bold tracking-[-0.02em]">{t(`facts.${key}.title`)}</dt>
              <dd className="mt-1.5 text-[1.0625rem] text-muted">{t(`facts.${key}.text`)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

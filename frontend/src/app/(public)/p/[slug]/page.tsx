'use client';

import { MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { PublicState } from '@/components/public-page';
import { Badge, cx, ErrorState, LinkButton, LoadingState } from '@/components/ui';
import { BIG, WIDTH } from '@/lib/layout';
import { doctorName, usePublicPractice } from '@/lib/public';

export default function PracticePage() {
  const { slug } = useParams<{ slug: string }>();
  const t = useTranslations('public');
  const locale = useLocale();
  const q = usePublicPractice(slug);

  if (q.isPending) return <PublicState><LoadingState /></PublicState>;
  if (q.isError) return <PublicState><ErrorState error={q.error} retry={() => q.refetch()} /></PublicState>;
  const { practice, locations, appointmentTypes, practitioners } = q.data;
  const longest = Math.max(1, ...appointmentTypes.map((a) => a.durationMinutes));

  return (
    <div className={cx(WIDTH, 'pt-6 pb-8 sm:pt-10')}>
      <h1 className={cx(BIG, 'max-w-5xl sm:text-[clamp(3rem,1rem+5vw,5.25rem)]')}>{practice.name}</h1>
      <p className="mt-4 text-xl text-muted">{practice.specialty}</p>
      <ul className="mt-6 flex flex-wrap gap-2 text-[0.9375rem] font-medium">
        {locations.map((l) => (
          <li key={l.id} className="flex min-h-11 items-center gap-2.5 rounded-3xl bg-white/60 px-4.5 py-2">
            <MapPin className="size-4 shrink-0" aria-hidden />
            {l.name}: {l.street}, {l.zip} {l.city}
          </li>
        ))}
        {practice.phone && (
          <li className="tabular flex min-h-11 items-center gap-2.5 rounded-3xl bg-white/60 px-4.5 py-2">
            <Phone className="size-4 shrink-0" aria-hidden />
            {practice.phone}
          </li>
        )}
      </ul>

      <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="types-title">
          <h2 id="types-title" className="mb-5 text-3xl font-bold tracking-[-0.035em]">{t('chooseReason')}</h2>
          <ul className="grid gap-2.5">
            {appointmentTypes.map((a) => (
              <li key={a.id}>
                <div data-panel className="grid items-center gap-x-6 gap-y-3 rounded-[2.25rem] bg-white p-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:py-4 sm:pr-4 sm:pl-6">
                  <div className="flex items-center gap-3 sm:block">
                    <span className="length" aria-hidden><i style={{ width: `${(a.durationMinutes / longest) * 100}%` }} /></span>
                    <span className="tabular text-sm font-semibold text-muted sm:mt-1 sm:block">{t('minutes', { n: a.durationMinutes })}</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xl leading-tight font-bold tracking-[-0.025em]">{locale === 'en' ? a.nameEn : a.name}</h3>
                    <p className="mt-1 text-[0.9375rem] text-muted">{a.description}</p>
                    {(!a.allowNewPatients || a.insuranceTypes.length < 3) && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {!a.allowNewPatients && <Badge tone="amber">{t('existingOnly')}</Badge>}
                        {a.insuranceTypes.length < 3 && <Badge tone="blue">{a.insuranceTypes.map((i) => t(`insurance.${i}`)).join(', ')}</Badge>}
                      </div>
                    )}
                  </div>
                  <LinkButton size="lg" href={`/p/${slug}/buchen?type=${a.id}`}>{t('book')}</LinkButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <aside className="grid content-start gap-10" aria-labelledby="team-title">
          <div>
            <h2 id="team-title" className="mb-5 text-3xl font-bold tracking-[-0.035em]">{t('team')}</h2>
            <ul className="grid gap-5">
              {practitioners.map((d) => (
                <li key={d.id} className="flex gap-3.5">
                  <i className="mt-0.5 h-10 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} aria-hidden />
                  <span>
                    <span className="block text-[1.0625rem] font-bold tracking-[-0.015em]">{doctorName(d)}</span>
                    <span className="block text-[0.9375rem] text-muted">{d.specialty}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[2.25rem] bg-sun px-7 pt-6 pb-7">
            <p className="text-xl leading-tight font-bold tracking-[-0.025em]">{t('noSlotHint')}</p>
            <p className="mt-2 text-[0.9375rem]">{t('waitlistText')}</p>
            <Link href={`/p/${slug}/warteliste`} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-ink px-5 py-2 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-brand-600">{t('joinWaitlist')}</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

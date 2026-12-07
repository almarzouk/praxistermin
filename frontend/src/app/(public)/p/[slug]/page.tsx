'use client';

import { Clock, MapPin, Phone } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Badge, Card, ErrorState, LinkButton, LoadingState } from '@/components/ui';
import { doctorName, usePublicPractice } from '@/lib/public';
import { readableOn } from '@/lib/format';

export default function PracticePage() {
  const { slug } = useParams<{ slug: string }>();
  const t = useTranslations('public');
  const locale = useLocale();
  const q = usePublicPractice(slug);

  if (q.isPending) return <div className="mx-auto max-w-5xl px-4 py-12"><LoadingState /></div>;
  if (q.isError) return <div className="mx-auto max-w-5xl px-4 py-12"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const { practice, locations, appointmentTypes, practitioners } = q.data;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="text-sm font-semibold text-brand-700">{practice.specialty}</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{practice.name}</h1>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
        {locations.map((l) => (
          <span key={l.id} className="inline-flex items-center gap-1.5">
            <MapPin className="size-4" aria-hidden />
            {l.name}: {l.street}, {l.zip} {l.city}
          </span>
        ))}
        {practice.phone && (
          <span className="inline-flex items-center gap-1.5">
            <Phone className="size-4" aria-hidden />
            {practice.phone}
          </span>
        )}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_280px]">
        <section aria-labelledby="types-title">
          <h2 id="types-title" className="mb-3 text-lg font-semibold">{t('chooseReason')}</h2>
          <ul className="grid gap-3">
            {appointmentTypes.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">{locale === 'en' ? a.nameEn : a.name}</h3>
                    <p className="mt-0.5 text-sm text-muted">{a.description}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge>
                        <Clock className="size-3" aria-hidden />
                        {t('minutes', { n: a.durationMinutes })}
                      </Badge>
                      {!a.allowNewPatients && <Badge tone="amber">{t('existingOnly')}</Badge>}
                      {a.insuranceTypes.length < 3 && <Badge tone="blue">{a.insuranceTypes.map((i) => t(`insurance.${i}`)).join(', ')}</Badge>}
                    </div>
                  </div>
                  <LinkButton href={`/p/${slug}/buchen?type=${a.id}`}>{t('book')}</LinkButton>
                </Card>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted">
            {t('noSlotHint')}{' '}
            <a href={`/p/${slug}/warteliste`} className="font-medium text-brand-700 underline">
              {t('joinWaitlist')}
            </a>
          </p>
        </section>
        <aside aria-labelledby="team-title">
          <h2 id="team-title" className="mb-3 text-lg font-semibold">{t('team')}</h2>
          <ul className="space-y-3">
            {practitioners.map((d) => (
              <li key={d.id} className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold" style={{ background: d.color, color: readableOn(d.color) }} aria-hidden>
                  {d.firstName[0]}
                  {d.lastName[0]}
                </span>
                <span>
                  <span className="block text-sm font-medium">{doctorName(d)}</span>
                  <span className="block text-xs text-muted">{d.specialty}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

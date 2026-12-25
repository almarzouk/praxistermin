'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Mark } from '@/components/chrome';
import { cx, ErrorState } from '@/components/ui';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';

interface Display {
  practiceName: string;
  locationName: string;
  called: { number: number; room: string | null; calledAt: string }[];
  waiting: number;
  updatedAt: string;
}

/** Waiting room screen. Shows call numbers and rooms only: no names ever reach this page. */
export default function DisplayPage() {
  const { key } = useParams<{ key: string }>();
  const t = useTranslations('display');
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['display', key], queryFn: () => api<Display>(`/public/display/${key}`), refetchInterval: 60_000 });
  const [now, setNow] = useState(() => new Date());
  const [live, setLive] = useState(false);
  const last = useRef<number | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const es = new EventSource(`/api/v1/public/display/${key}/stream`);
    es.addEventListener('display', (ev) => {
      qc.setQueryData(['display', key], JSON.parse((ev as MessageEvent).data));
      setLive(true);
    });
    es.onerror = () => setLive(false);
    const clock = setInterval(() => setNow(new Date()), 15_000);
    return () => {
      es.close();
      clearInterval(clock);
    };
  }, [key, qc]);

  const top = q.data?.called[0]?.number ?? null;
  useEffect(() => {
    if (top !== null && last.current !== null && top !== last.current) {
      setFlash(true);
      const id = setTimeout(() => setFlash(false), 4000);
      last.current = top;
      return () => clearTimeout(id);
    }
    last.current = top;
  }, [top]);

  if (q.isError) return <main id="main" className="grid min-h-screen place-items-center"><ErrorState error={q.error} /></main>;
  const d = q.data;
  const first = d?.called[0];
  return (
    <main id="main" className="on-ink flex min-h-screen flex-col bg-ink p-5 text-white sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="flex items-center gap-4">
          <Mark className="size-14 rounded-[1.15rem] ring-2 ring-white/20" />
          <div>
            <p className="text-2xl font-bold tracking-[-0.03em] sm:text-3xl">{d?.practiceName}</p>
            <p className="text-lg text-daylight">{d?.locationName}</p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="tabular text-5xl leading-none font-bold tracking-[-0.04em] sm:text-6xl">{fmt.time(now)}</p>
          <p className="mt-1 text-lg text-daylight">{fmt.dateLong(now, locale)}</p>
        </div>
      </header>
      <section className="mt-8 grid flex-1 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" aria-live="assertive" aria-atomic="true">
        <div className={cx('flex flex-col items-center justify-center rounded-[3.5rem] p-8 text-center hyphens-auto transition-colors duration-500', flash ? 'bg-sun text-ink' : first ? 'bg-brand-300 text-ink' : 'bg-white/10')}>
          <p className="text-3xl font-semibold">{t('nowCalling')}</p>
          {first ? (
            <>
              <p key={first.number} className="pop tabular my-2 text-[clamp(9rem,26vw,24rem)] leading-[0.85] font-bold tracking-[-0.07em]">{first.number}</p>
              <p className="mt-6 max-w-full text-4xl font-bold tracking-[-0.03em] sm:text-5xl">{first.room ? t('toRoom', { room: first.room }) : t('toReception')}</p>
            </>
          ) : (
            <p className="mt-6 max-w-full text-4xl font-bold tracking-[-0.03em]">{t('nobody')}</p>
          )}
        </div>
        <div className="flex flex-col rounded-[3.5rem] bg-white/10 p-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">{t('recent')}</h2>
          <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-2.5">
            {d?.called.slice(1, 7).map((c) => (
              <li key={c.number} className="flex h-20 items-center gap-5 rounded-full bg-white/10 pr-8 pl-2.5 text-2xl">
                <span className="tabular grid h-15 w-24 place-items-center rounded-full bg-white text-3xl font-bold text-ink">{c.number}</span>
                <span className="min-w-0 truncate font-medium">{c.room ?? t('reception')}</span>
              </li>
            ))}
          </ul>
          <p className="mt-auto pt-8 text-xl font-semibold">{t('waiting', { n: d?.waiting ?? 0 })}</p>
          {/* One capsule per waiting person, no names and no numbers. */}
          <div className="mt-3 flex flex-wrap gap-2" aria-hidden>{Array.from({ length: Math.min(24, d?.waiting ?? 0) }, (_, i) => <i key={i} className="h-10 w-5 rounded-full bg-sun" />)}</div>
        </div>
      </section>
      <footer className="mt-6 flex flex-wrap justify-between gap-2 text-daylight">
        <p>{t('privacyNote')}</p>
        <p className="inline-flex items-center gap-2"><i className={cx('size-2.5 rounded-full', live ? 'bg-brand-300' : 'bg-sun')} aria-hidden />{live ? t('live') : t('offline')}</p>
      </footer>
    </main>
  );
}

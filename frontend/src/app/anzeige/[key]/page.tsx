'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/ui';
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

  if (q.isError) return <main id="main" className="grid min-h-screen place-items-center bg-slate-900 text-white"><ErrorState error={q.error} /></main>;
  const d = q.data;
  return (
    <main id="main" className="flex min-h-screen flex-col bg-slate-900 p-8 text-white">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-semibold">{d?.practiceName}</p>
          <p className="text-lg text-slate-300">{d?.locationName}</p>
        </div>
        <div className="text-right">
          <p className="tabular text-5xl font-semibold">{fmt.time(now)}</p>
          <p className="text-slate-300">{fmt.dateLong(now, locale)}</p>
        </div>
      </header>
      <section className="mt-10 grid flex-1 gap-8 lg:grid-cols-[2fr_1fr]" aria-live="assertive" aria-atomic="true">
        <div className={`flex flex-col items-center justify-center rounded-3xl p-10 transition-colors ${flash ? 'bg-brand-500' : 'bg-slate-800'}`}>
          <p className="text-3xl text-slate-200">{t('nowCalling')}</p>
          {d?.called[0] ? (
            <>
              <p className="tabular my-6 text-[10rem] leading-none font-bold">{d.called[0].number}</p>
              <p className="text-4xl font-semibold">{d.called[0].room ? t('toRoom', { room: d.called[0].room }) : t('toReception')}</p>
            </>
          ) : (
            <p className="mt-8 text-3xl text-slate-400">{t('nobody')}</p>
          )}
        </div>
        <div className="rounded-3xl bg-slate-800 p-8">
          <h2 className="text-2xl text-slate-200">{t('recent')}</h2>
          <ul className="mt-6 space-y-4">
            {d?.called.slice(1, 7).map((c) => (
              <li key={c.number} className="flex items-center justify-between rounded-xl bg-slate-700 px-5 py-4 text-2xl">
                <span className="tabular font-bold">{c.number}</span>
                <span className="text-slate-200">{c.room ?? t('reception')}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xl text-slate-300">{t('waiting', { n: d?.waiting ?? 0 })}</p>
        </div>
      </section>
      <footer className="mt-6 flex justify-between text-sm text-slate-400">
        <p>{t('privacyNote')}</p>
        <p>{live ? t('live') : t('offline')}</p>
      </footer>
    </main>
  );
}

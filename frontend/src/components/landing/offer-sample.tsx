'use client';

import { Check, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { cx } from '../ui';

const DAY = ['13:45', '14:00', '14:15', '14:30', '14:45'];
const FREED = 2;
/** In the order they joined. Only people whose wish fits type and date are asked. */
const PEOPLE = [
  { key: 'albers', fits: false },
  { key: 'demir', fits: false },
  { key: 'novak', fits: true },
  { key: 'brandt', fits: true },
] as const;
const ASKED = PEOPLE.flatMap((p, i) => (p.fits ? [i] : []));

/** What happens after a cancellation. One person at a time gets the offer, for two hours. */
export function OfferSample() {
  const t = useTranslations('home.offer');
  const [turn, setTurn] = useState<number | null>(null);
  const [taken, setTaken] = useState(false);
  const cancelled = turn !== null;
  const asked = cancelled ? ASKED[turn] : undefined;
  const open = cancelled && asked === undefined;

  return (
    <article className="flex flex-col rounded-[2.75rem] bg-sun px-6 py-8 sm:px-10 sm:py-10">
      <h3 className="text-[1.75rem] leading-[1.1] font-bold tracking-[-0.035em]">{t('title')}</h3>
      <p className="mt-3 max-w-xl text-[1.0625rem]">{t('text')}</p>

      <ol className="mt-7 grid grid-cols-5 gap-1.5 rounded-3xl bg-white/45 p-1.5" aria-label={t('day')}>
        {DAY.map((time, i) => {
          const gap = i === FREED && cancelled && !taken;
          return (
            <li key={time} className={cx('tabular grid h-20 place-items-center rounded-[1.125rem] text-[0.9375rem] font-bold transition-colors duration-300', gap ? 'outline-2 -outline-offset-2 outline-ink outline-dashed' : i === FREED ? 'bg-ink text-white' : 'bg-white')}>
              <span className="text-center leading-tight">{time}{i === FREED && taken && <small className="block text-xs font-semibold">{t('people.' + PEOPLE[asked!].key + '.name' as 'people.novak.name')}</small>}</span>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 flex min-h-11 flex-wrap items-center gap-2">
        {!cancelled && <button type="button" onClick={() => setTurn(0)} className="h-11 rounded-full bg-ink px-5 font-semibold text-white transition-colors hover:bg-brand-700">{t('cancel')}</button>}
        <p className={cx('font-semibold', !cancelled && 'sr-only')} aria-live="polite">{taken ? t('done') : open ? t('open') : cancelled ? t('asking') : ''}</p>
        {(taken || open) && <button type="button" onClick={() => { setTurn(null); setTaken(false); }} className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-white px-4.5 font-semibold transition-colors hover:bg-ink hover:text-white"><RotateCcw className="size-4" aria-hidden />{t('again')}</button>}
      </div>

      <ol className="mt-5 grid flex-1 content-between gap-1.5" aria-label={t('list')}>
        {PEOPLE.map((p, i) => {
          const now = asked === i && !taken;
          const passed = cancelled && p.fits && (asked === undefined || i < asked);
          return (
            <li key={p.key} className={cx('rounded-[1.75rem] transition-colors duration-300', now ? 'bg-white p-1.5' : 'bg-white/35 px-1.5')}>
              <div className="flex min-h-14 items-center gap-3 pr-2 pl-3">
                <span className="tabular w-5 shrink-0 font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1 leading-tight"><span className="block font-semibold">{t(`people.${p.key}.name`)}</span><span className="block text-sm">{t(`people.${p.key}.wish`)}</span></span>
                {cancelled && (
                  <span className={cx('shrink-0 text-right text-sm font-semibold', asked === i && taken && 'inline-flex items-center gap-1.5')}>
                    {asked === i && taken ? <><Check className="size-4" aria-hidden />{t('accepted')}</> : !p.fits ? t(`people.${p.key}.why` as 'people.demir.why') : passed ? t('expired') : now ? t('twoHours') : ''}
                  </span>
                )}
              </div>
              {now && (
                <div className="flex flex-wrap gap-1.5 p-1.5 pt-1">
                  <button type="button" onClick={() => setTaken(true)} className="h-11 flex-1 rounded-full bg-ink px-4 font-semibold whitespace-nowrap text-white transition-colors hover:bg-brand-700">{t('accept')}</button>
                  <button type="button" onClick={() => setTurn(turn! + 1)} className="h-11 flex-1 rounded-full bg-brand-100 px-4 font-semibold whitespace-nowrap transition-colors hover:bg-brand-200">{t('ignore')}</button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}

'use client';

import { Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { DEMO } from '../chrome';
import { WIDTH } from '@/lib/layout';
import { busiest, clock, crowd, phaseAt, type Lane, type Visit } from '../day/model';
import { PracticeDay } from '../day/practice-day';
import { useScrub } from '../day/use-scrub';
import { WaitingRoom } from '../day/waiting-room';
import { DemoLogins } from '../demo-logins';
import { cx } from '../ui';
import { sampleDay } from './sample';

const OPENS = 8 * 60 + 40;

export function Hero() {
  const t = useTranslations('home');
  const td = useTranslations('day');
  const { lanes, visits } = useMemo(() => sampleDay((id) => t(`types.${id}`), (name) => name), [t]);
  const moments = useMemo(() => crowd(visits, 1440), [visits]);
  const full = (busiest(moments) ?? OPENS) + 3;
  const [spot, setSpot] = useState<string | null>(null);
  const scrub = useScrub(OPENS, { seconds: 42 });
  const { t: time, playing, toggle, set, play } = scrub;
  const minute = Math.floor(time);
  const waiting = visits.filter((v) => phaseAt(v, minute, 1440) === 'waiting').length;

  // The morning starts by itself and rests when the waiting room is at its fullest.
  useEffect(() => {
    const id = window.setTimeout(() => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? set(full) : play(OPENS, full)), 700);
    return () => window.clearTimeout(id);
  }, [play, set, full]);

  const laneText = (lane: Lane) => {
    const list = visits.filter((v) => v.lane === lane.key);
    const inRoom = list.find((v) => phaseAt(v, minute, 1440) === 'room');
    const n = list.filter((v) => phaseAt(v, minute, 1440) === 'waiting').length;
    if (inRoom) return td('treats', { name: inRoom.label, n });
    if (n) return td('nWaiting', { n });
    const next = list.find((v) => v.start > minute && v.status !== 'no_show');
    return next ? td('freeUntil', { time: clock(next.start) }) : td('finished');
  };
  const button = (
    <button type="button" onClick={toggle} className="inline-flex h-11 items-center gap-2 rounded-full bg-white pr-5 pl-4 text-[0.9375rem] font-semibold transition-colors hover:bg-brand-100">
      {playing ? <Pause className="size-4.5 fill-current" aria-hidden /> : <Play className="size-4.5 fill-current" aria-hidden />}
      {playing ? td('pause') : td('play')}
    </button>
  );

  return (
    <section className={cx(WIDTH, 'pt-3 sm:pt-5')} aria-labelledby="hero">
      <div className="grid items-end gap-x-12 gap-y-5 lg:grid-cols-[1fr_21rem]">
        <h1 id="hero" className="text-[clamp(3.125rem,7.1vw,6.5rem)] leading-[0.94] font-bold tracking-[-0.055em] sm:whitespace-pre-line">{t('title')}</h1>
        <p className="max-w-xl text-lg leading-snug lg:pb-2">{t('lead')}</p>
      </div>
      {DEMO && (
        <div className="mt-7">
          <h2 className="sr-only">{t('demoTitle')}</h2>
          <DemoLogins className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4" />
          <p className="mt-3 text-[0.9375rem] text-muted">{t('demoText')}</p>
        </div>
      )}
      <div className="mt-5 md:mt-3">
        <div className="mb-3 md:hidden">{button}</div>
        <PracticeDay
          label={t('pictureLabel')} lanes={lanes} visits={visits} known={1440} t={time} onTime={set} spot={spot} moments={moments} laneText={laneText}
          onPick={(v: Visit) => set(v.start)}
          corner={button}
          crowdText={<><b>{td('waitingRoom')}</b><span>{td('dotNote')}</span></>}
          spoken={td('spoken', { time: clock(minute), n: waiting })}
        />
      </div>
      <div className="mt-6"><WaitingRoom visits={visits} t={time} known={1440} seats={14} onPoint={setSpot} onPick={(v) => set(v.start)} /></div>
      <p className="mt-5 text-[0.9375rem] text-muted md:pl-53">{t('pictureNote')}</p>
    </section>
  );
}

'use client';

import { RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type CSSProperties } from 'react';
import { clock, DAY_FROM, DAY_TO } from '../day/model';
import { cx } from '../ui';
import { Choice } from '../viz';

const RULES = [
  { id: 'impfung', minutes: 10, lead: 120, online: true },
  { id: 'kontrolle', minutes: 15, lead: 120, online: true },
  { id: 'checkup', minutes: 30, lead: 1440, online: true },
  { id: 'ekg', minutes: 30, lead: 0, online: false },
] as const;
type Rule = (typeof RULES)[number];
type Day = 'today' | 'tomorrow';

const NOW = 9 * 60;
const HOURS: [number, number][] = [[480, 720], [840, 1080]];
const TAKEN: Record<Day, [number, number][]> = {
  today: [[480, 495], [495, 525], [540, 550], [550, 580], [600, 615], [630, 660], [675, 690], [690, 720], [840, 870], [870, 880], [900, 930], [960, 975], [975, 1005], [1035, 1050]],
  tomorrow: [[480, 510], [525, 540], [555, 585], [600, 610], [645, 675], [840, 855], [885, 915], [930, 945], [990, 1020]],
};
const at = (m: number) => (m - DAY_FROM) / (DAY_TO - DAY_FROM);
const place = (from: number, to: number) => ({ '--l': at(from), '--w': at(to) - at(from) }) as CSSProperties;

/** Free times the way the server finds them: consultation hours minus lead time, absences and everything already booked. */
export function SlotsSample() {
  const t = useTranslations('home');
  const [rule, setRule] = useState<Rule>(RULES[1]);
  const [day, setDay] = useState<Day>('today');
  const [away, setAway] = useState(false);
  const [mine, setMine] = useState<{ day: Day; from: number; to: number }[]>([]);
  const [ghost, setGhost] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);

  const earliest = NOW + rule.lead - (day === 'tomorrow' ? 1440 : 0);
  const booked = useMemo(() => mine.filter((m) => m.day === day), [mine, day]);
  const free = useMemo(() => {
    if (!rule.online) return [];
    const busy = [...TAKEN[day], ...booked.map((b) => [b.from, b.to] as [number, number]), ...(away ? [[840, 1080] as [number, number]] : [])];
    return HOURS.flatMap(([from, to]) => Array.from({ length: Math.floor((to - from) / 15) }, (_, i) => from + i * 15).filter((s) => s + rule.minutes <= to && s >= earliest && !busy.some(([a, b]) => s < b && a < s + rule.minutes)));
  }, [rule, day, away, booked, earliest]);

  const book = (s: number) => {
    setMine((all) => [...all, { day, from: s, to: s + rule.minutes }]);
    setGhost(null);
    setLast(s);
  };
  const change = (fn: () => void) => { fn(); setLast(null); setGhost(null); };
  const lead = earliest > 480 ? Math.min(earliest, 1080) : null;
  const message = last !== null ? t('slots.booked', { time: clock(last) }) : !rule.online ? t('slots.offline') : earliest >= 1080 ? t('slots.tooSoon') : free.length ? t('slots.count', { n: free.length }) : t('slots.none');

  return (
    <article data-panel className="rounded-[2.75rem] bg-white px-6 py-8 sm:px-10 sm:py-10">
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[24rem_1fr]">
        <div>
          <h3 className="text-[1.75rem] leading-[1.1] font-bold tracking-[-0.035em]">{t('slots.title')}</h3>
          <p className="mt-3 text-[1.0625rem] text-muted">{t('slots.text')}</p>
          <ul className="mt-6 grid gap-2" aria-label={t('slots.type')}>
            {RULES.map((r) => (
              <li key={r.id}>
                <button type="button" aria-pressed={rule.id === r.id} onClick={() => change(() => setRule(r))} className={cx('flex h-14 w-full items-center gap-4 rounded-full pr-5 pl-3 text-start transition-colors', rule.id === r.id ? 'bg-ink text-white' : 'bg-surface hover:bg-brand-100')}>
                  <span className="flex w-14 shrink-0 sm:w-20" aria-hidden><i className={cx('h-8 rounded-full', rule.id === r.id ? 'bg-brand-300' : 'bg-brand-200')} style={{ width: `${(r.minutes / 30) * 100}%` }} /></span>
                  <span className="min-w-0 flex-1 leading-tight font-semibold">{t(`types.${r.id}`)}</span>
                  <span className="tabular text-sm font-medium whitespace-nowrap">{t('slots.minutes', { n: r.minutes })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex min-w-0 flex-col justify-center">
          <div className="flex flex-wrap items-center gap-2">
            <Choice label={t('slots.day')} value={day} onChange={(d) => change(() => setDay(d))} options={(['today', 'tomorrow'] as const).map((d) => ({ value: d, label: t(`slots.${d}`) }))} />
            <button type="button" aria-pressed={away} onClick={() => change(() => setAway(!away))} className={cx('h-10 rounded-full px-4 text-sm font-semibold transition-colors', away ? 'bg-ink text-white' : 'bg-surface hover:bg-brand-100')}>{t('slots.away')}</button>
            {mine.length > 0 && <button type="button" onClick={() => change(() => setMine([]))} className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-semibold hover:bg-surface"><RotateCcw className="size-4" aria-hidden />{t('reset')}</button>}
          </div>
          <div className="pd mx-0! mt-7 mb-6 [--lane:6.5rem] [--name:0px]" aria-hidden>
            <div className="relative h-7">{[8, 10, 12, 14, 16, 18].map((h) => <span key={h} className="tabular absolute -translate-x-1/2 text-sm font-semibold text-muted" style={{ left: `${at(h * 60) * 100}%` }}>{h}</span>)}</div>
            <div className="pd-track bg-surface!">
              {HOURS.map(([a, b]) => <span key={a} className={cx('pd-open bg-brand-100!', away && a === 840 && 'opacity-0')} style={place(a, b)} />)}
              {lead && <span className="pd-lead" style={place(480, lead)} />}
              {away && <span className="pd-off" style={place(840, 1080)}>{t('slots.awayNote')}</span>}
              {TAKEN[day].filter(([a]) => !away || a < 840).map(([a, b]) => <span key={a} className="pd-pill" data-phase="done" style={{ ...place(a, b), '--h': 1 } as CSSProperties}><i /></span>)}
              {booked.map((b) => <span key={b.from} className="pd-pill pd-mine" style={place(b.from, b.to)} />)}
              {ghost !== null && <span className="pd-pill pd-ghost" style={place(ghost, ghost + rule.minutes)} />}
              {day === 'today' && <span className="pd-clock" style={{ left: `${at(NOW) * 100}%` }}><b>{clock(NOW)}</b></span>}
            </div>
          </div>
          <p className="mt-5 min-h-7 text-xl font-bold tracking-[-0.02em]" aria-live="polite">{message}</p>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('slots.list')}>
            {free.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => book(s)} onPointerEnter={() => setGhost(s)} onPointerLeave={() => setGhost(null)} onFocus={() => setGhost(s)} onBlur={() => setGhost(null)} className="tabular h-12 rounded-full bg-brand-100 px-4.5 font-semibold transition-colors hover:bg-ink hover:text-white">{clock(s)}</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

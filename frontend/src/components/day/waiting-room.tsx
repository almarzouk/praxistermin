'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, type ReactNode } from 'react';
import { cx } from '../ui';
import { clock, level, phaseAt, seatPlan, waitAt, type Visit } from './model';

const SOON = 15;

/**
 * The waiting room from above. A seat fills up with the minutes its person has been waiting.
 * After the present there is only the plan, so seats show who is due next instead.
 */
export function WaitingRoom({ visits, t: time, known, names, seats = 12, aside, onPick, onPoint }: { visits: Visit[]; t: number; known: number; names?: boolean; seats?: number; aside?: ReactNode; onPick?: (v: Visit) => void; onPoint?: (id: string | null) => void }) {
  const t = useTranslations('day');
  const minute = Math.floor(time);
  const plan = useMemo(() => seatPlan(visits), [visits]);
  const planned = minute > known;
  const taken = new Map<number, Visit>();
  if (planned) visits.filter((v) => v.status !== 'no_show' && v.start >= minute && v.start < minute + SOON).forEach((v, i) => taken.set(i, v));
  else for (const v of visits) if (phaseAt(v, minute, known) === 'waiting') taken.set(plan.get(v.id) ?? 0, v);
  const count = Math.max(seats, ...[...taken.keys()].map((k) => k + 1));
  const longest = planned ? 0 : Math.max(0, ...[...taken.values()].map((v) => waitAt(v, minute)));

  return (
    <section className="wr" aria-label={t('waitingRoom')}>
      <div className="wr-text">
        <h3>{t(planned ? 'roomPlanned' : 'roomAt', { time: clock(minute) })}</h3>
        <p>
          <b className="tabular">{taken.size}</b>
          <span>
            {t(planned ? 'dueSoon' : 'peopleWait', { n: taken.size })}
            {longest > 0 && <small data-wait={level(longest)}>{t('longest', { n: longest })}</small>}
          </span>
        </p>
      </div>
      <ul className="wr-seats">
        {Array.from({ length: count }, (_, i) => {
          const v = taken.get(i);
          if (!v) return <li key={i} className="wr-seat" aria-hidden><span className="wr-back" /><span className="wr-cushion" /></li>;
          const wait = planned ? 0 : waitAt(v, minute);
          const body = (
            <>
              <span className="wr-back tabular">{v.number ?? ''}</span>
              <span className="wr-cushion">
                {!planned && <i style={{ height: `${Math.min(100, 14 + (wait / 40) * 86)}%` }} />}
                <b className="tabular">{planned ? clock(v.start) : wait}</b>
                {!planned && <small>{t('min')}</small>}
              </span>
              {names && <span className="wr-name">{v.label.split(',')[0]}</span>}
              <span className="sr-only">{planned ? `, ${v.type}` : `, ${t('waitsSince', { n: wait })}, ${v.type}`}</span>
            </>
          );
          const cls = cx('wr-seat wr-taken', planned && 'wr-due');
          return (
            <li key={i} className={cls} data-wait={level(wait)} onPointerEnter={() => onPoint?.(v.id)} onPointerLeave={() => onPoint?.(null)} onFocus={() => onPoint?.(v.id)} onBlur={() => onPoint?.(null)} title={`${names ? `${v.label} · ` : ''}${v.type}`}>
              {v.href ? <Link href={v.href} prefetch={false}>{body}</Link> : onPick ? <button type="button" onClick={() => onPick(v)}>{body}</button> : <div>{body}</div>}
            </li>
          );
        })}
      </ul>
      {aside}
    </section>
  );
}

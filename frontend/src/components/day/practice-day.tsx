'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useWidth } from '../viz/core';
import { cx } from '../ui';
import { clock, DAY_FROM, DAY_TO, level, phaseAt, waitAt, type Lane, type Moment, type Phase, type Visit } from './model';

export type ColourBy = 'phase' | 'type' | 'source';
/** Booking sources keep these colours in the picture and in every chart. */
export const SOURCE_COLOR: Record<string, string> = { online: 'var(--viz-1)', phone: 'var(--viz-3)', walk_in: 'var(--viz-4)', recall: 'var(--viz-5)', waitlist: 'var(--viz-6)' };

const SPAN = DAY_TO - DAY_FROM;
const share = (minute: number) => Math.min(1, Math.max(0, (minute - DAY_FROM) / SPAN));
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => DAY_FROM + i * 60);

const Pill = memo(function Pill({ visit, phase, wait, colour, dim, spot, first, onHover, onPick }: {
  visit: Visit; phase: Phase; wait: ReturnType<typeof level> | null; colour: ColourBy; dim: boolean; spot: boolean; first: boolean; onHover: (v: Visit | null) => void; onPick?: (v: Visit) => void;
}) {
  const t = useTranslations('day');
  const props = {
    className: 'pd-pill',
    'data-pill': '',
    'data-phase': phase,
    'data-wait': wait ?? undefined,
    'data-dim': dim || undefined,
    'data-spot': spot || undefined,
    tabIndex: first ? 0 : -1,
    style: {
      '--l': share(visit.start), '--w': share(visit.end) - share(visit.start),
      ...(colour !== 'phase' && { '--c': colour === 'type' ? visit.color : SOURCE_COLOR[visit.source] }),
    } as CSSProperties,
    'aria-label': `${clock(visit.start)} ${visit.label}, ${visit.type}, ${t(`phase.${phase}`)}`,
    onPointerEnter: () => onHover(visit),
    onPointerLeave: () => onHover(null),
    onFocus: () => onHover(visit),
    onBlur: () => onHover(null),
  };
  return visit.href ? (
    <Link href={visit.href} prefetch={false} {...props}><i /></Link>
  ) : (
    <button type="button" onClick={() => onPick?.(visit)} {...props}><i /></button>
  );
});

function Dots({ moments, label }: { moments: Moment[]; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>(960);
  const top = Math.max(4, ...moments.map((m) => m.waits.length));
  const col = width / moments.length;
  const gap = Math.min(9, col);
  const height = Math.max(46, top * gap + 6);
  const dots = useMemo(
    () => moments.flatMap((m, i) => m.waits.map((w, k) => <circle key={`${i}-${k}`} cx={(i + 0.5) * col} cy={height - 5 - k * gap} r={Math.max(1.6, gap * 0.38)} data-wait={level(w)} />)),
    [moments, col, gap, height],
  );
  return (
    <div ref={ref} className="pd-dots" role="img" aria-label={label} style={{ height }}>
      <svg width={width} height={height} aria-hidden className="pd-dots-later">{dots}</svg>
      <div className="pd-dots-until"><svg width={width} height={height} aria-hidden>{dots}</svg></div>
    </div>
  );
}

interface Props {
  label: string;
  lanes: Lane[];
  visits: Visit[];
  known: number;
  t: number;
  onTime: (minute: number) => void;
  colour?: ColourBy;
  match?: (v: Visit) => boolean;
  laneText: (lane: Lane) => ReactNode;
  /** The hand usually moves through all lanes. In a week, other days are complete or still to come. */
  laneTime?: (key: string) => 'hand' | 'past' | 'future';
  onLane?: (key: string) => void;
  activeLane?: string;
  live?: boolean;
  onPick?: (v: Visit) => void;
  /** Id of a visit pointed at elsewhere, for example its seat in the waiting room. */
  spot?: string | null;
  moments: Moment[];
  crowdText: ReactNode;
  spoken: string;
  /** Something small above the names, left of the hours. */
  corner?: ReactNode;
}

/** One practice day: a white track per doctor, capsules for appointments, dots for waiting people and one time hand through everything. */
export function PracticeDay({ label, lanes, visits, known, t: time, onTime, colour = 'phase', match, laneText, laneTime, onLane, activeLane, live, onPick, spot, moments, crowdText, spoken, corner }: Props) {
  const t = useTranslations('day');
  const [over, setHover] = useState<Visit | null>(null);
  const hover = over ?? (spot ? (visits.find((v) => v.id === spot) ?? null) : null);
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const minute = Math.floor(time);
  const byLane = useMemo(() => {
    const map = new Map<string, Visit[]>();
    for (const v of visits) map.set(v.lane, [...(map.get(v.lane) ?? []), v]);
    return map;
  }, [visits]);

  // On phones the picture is wider than the screen: keep the hand in view.
  useEffect(() => {
    const box = scroller.current;
    const line = track.current;
    if (!box || !line || box.scrollWidth <= box.clientWidth + 2) return;
    const x = line.offsetLeft + share(time) * line.offsetWidth;
    const margin = box.clientWidth * 0.22;
    if (x < box.scrollLeft + margin || x > box.scrollLeft + box.clientWidth - margin) box.scrollLeft = dragging.current ? box.scrollLeft + Math.sign(x - box.scrollLeft - box.clientWidth / 2) * 6 : x - box.clientWidth / 2;
  }, [time]);

  const at = (event: PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    onTime(Math.round(DAY_FROM + Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * SPAN));
  };
  const grab = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragging.current = true;
      at(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => dragging.current && at(e),
    onPointerUp: () => { dragging.current = false; },
    onPointerCancel: () => { dragging.current = false; },
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -60, PageUp: 60 }[e.key];
    const next = step !== undefined ? minute + step : e.key === 'Home' ? DAY_FROM : e.key === 'End' ? DAY_TO : null;
    if (next === null) return;
    e.preventDefault();
    onTime(Math.min(DAY_TO, Math.max(DAY_FROM, next)));
  };
  /** Arrow keys walk through the capsules of a lane, so Tab only stops once per doctor. */
  const walk = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-pill]')];
    const next = all[all.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <div className="pd" role="group" aria-label={label} style={{ '--h': share(time) } as CSSProperties}>
      <div className="pd-scroll" ref={scroller}>
        <div className="pd-body">
          <div className="pd-axis" {...grab}>
            <div className="pd-over" ref={track}>
              {HOURS.map((h) => <span key={h} style={{ left: `${share(h) * 100}%` }} aria-hidden>{h / 60}</span>)}
            </div>
          </div>
          {corner && <div className="pd-corner">{corner}</div>}
          <div className="pd-beam" aria-hidden><i /></div>
          {lanes.map((lane) => {
            const mode = laneTime?.(lane.key) ?? 'hand';
            const laneMinute = mode === 'hand' ? minute : mode === 'past' ? 1440 : 0;
            const laneKnown = mode === 'hand' ? known : laneMinute;
            const list = byLane.get(lane.key) ?? [];
            const here = hover && hover.lane === lane.key ? hover : null;
            const place = here ? share((here.start + here.end) / 2) : 0;
            const phase = here ? phaseAt(here, laneMinute, laneKnown) : 'expected';
            const name = (
              <>
                <b>{lane.color && <i style={{ background: lane.color }} aria-hidden />}{lane.name}</b>
                <span>{laneText(lane)}</span>
              </>
            );
            return (
              <div key={lane.key} className={cx('pd-lane', activeLane === lane.key && 'pd-active')} style={mode === 'hand' ? undefined : ({ '--h': mode === 'past' ? 1 : 0 } as CSSProperties)}>
                {onLane ? <button type="button" className="pd-name" aria-pressed={activeLane === lane.key} onClick={() => onLane(lane.key)}>{name}</button> : <div className="pd-name">{name}</div>}
                <div className="pd-track" role="group" aria-label={lane.name} onKeyDown={walk}>
                  {lane.hours.map(([from, to]) => <span key={from} className="pd-open" style={{ '--l': share(from), '--w': share(to) - share(from) } as CSSProperties} aria-hidden />)}
                  {lane.note && <span className="pd-note">{lane.note}</span>}
                  {here?.arrived != null && (
                    <span className="pd-tail" data-wait={level(waitAt(here, laneMinute))} style={{ '--l': share(here.arrived), '--w': share(here.called ?? Math.max(here.arrived, laneMinute)) - share(here.arrived) } as CSSProperties} aria-hidden />
                  )}
                  {list.map((v, i) => {
                    const p = phaseAt(v, laneMinute, laneKnown);
                    return <Pill key={v.id} visit={v} phase={p} wait={p === 'waiting' ? level(waitAt(v, laneMinute)) : null} colour={colour} dim={match ? !match(v) : false} spot={spot === v.id} first={i === 0} onHover={setHover} onPick={onPick} />;
                  })}
                  {here && (
                    <div className={cx('pd-tip', place > 0.72 && 'pd-tip-end', place < 0.14 && 'pd-tip-start')} style={{ left: `${place * 100}%` }} aria-hidden>
                      <small>{clock(here.start)} – {clock(here.end)}</small>
                      <b>{here.label}</b>
                      <span>{here.type}</span>
                      <span className="pd-tip-phase" data-phase={phase}>
                        <i />
                        {t(`phase.${phase}`)}
                        {here.arrived !== null && phase !== 'expected' && ` · ${t(phase === 'waiting' ? 'waitsSince' : 'waited', { n: waitAt(here, laneMinute) })}`}
                      </span>
                      <span>{t(`source.${here.source}`)}{here.room ? ` · ${here.room}` : ''}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div className="pd-crowd" {...grab}>
            <div className="pd-name">{crowdText}</div>
            <Dots moments={moments} label={t('crowdLabel')} />
          </div>
          <div className="pd-hand">
            <div className="pd-over">
              <div
                className={cx('pd-knob', live && 'pd-live')}
                role="slider"
                tabIndex={0}
                aria-label={t('hand')}
                aria-valuemin={DAY_FROM}
                aria-valuemax={DAY_TO}
                aria-valuenow={minute}
                aria-valuetext={spoken}
                onKeyDown={keys}
                {...grab}
              >
                {clock(minute)}
              </div>
              <i aria-hidden />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

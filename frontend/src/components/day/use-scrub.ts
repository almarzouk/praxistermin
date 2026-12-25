import { useCallback, useEffect, useRef, useState } from 'react';
import { DAY_FROM, DAY_TO } from './model';

/**
 * The time hand. `home` is where it rests (the present, or the fullest moment of a finished day);
 * dragging or playing takes it away from there until `reset`.
 */
export function useScrub(home: number, { from = DAY_FROM, to = DAY_TO, seconds = 26 }: { from?: number; to?: number; seconds?: number } = {}) {
  const [held, setHeld] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const t = Math.min(to, Math.max(from, held ?? home));
  const current = useRef(t);
  const stop = useRef(to);
  useEffect(() => {
    current.current = t;
  }, [t]);

  useEffect(() => {
    if (!playing) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      // Without motion the day advances in quarter hours instead of gliding.
      if (now - last >= (still ? 900 : 30)) {
        const next = current.current + (still ? 15 : ((now - last) / 1000) * ((to - from) / seconds));
        last = now;
        current.current = Math.min(stop.current, next);
        setHeld(current.current);
        if (next >= stop.current) {
          setPlaying(false);
          return;
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, from, to, seconds]);

  const set = useCallback((minute: number) => {
    setPlaying(false);
    setHeld(minute);
  }, []);
  const reset = useCallback(() => {
    setPlaying(false);
    setHeld(null);
  }, []);
  const toggle = useCallback(() => {
    stop.current = to;
    if (!playing && current.current >= to - 1) {
      current.current = from;
      setHeld(from);
    }
    setPlaying((on) => !on);
  }, [playing, from, to]);
  /** Plays from `start`, until the end of the day or until a given minute. */
  const play = useCallback((start?: number, until = to) => {
    stop.current = until;
    if (start !== undefined) {
      current.current = start;
      setHeld(start);
    }
    setPlaying(true);
  }, [to]);
  return { t, playing, away: held !== null, set, reset, toggle, play };
}

'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { addDays, fmt, today } from '@/lib/format';
import type { Slot } from '@/lib/types';
import { Button, cx, EmptyState, ErrorState, LoadingState } from './ui';

/** Week-by-week slot browser. The server computes every slot; this only renders and selects. */
export function SlotPicker({
  queryKey,
  fetchSlots,
  value,
  onChange,
  practitionerNames,
  days = 7,
  minDate,
}: {
  queryKey: unknown[];
  fetchSlots: (from: string, to: string) => Promise<Slot[]>;
  value: Slot | null;
  onChange: (s: Slot) => void;
  practitionerNames?: Record<string, string>;
  days?: number;
  minDate?: string;
}) {
  const t = useTranslations('slots');
  const locale = useLocale();
  const start0 = minDate ?? today();
  const [from, setFrom] = useState(start0);
  const to = addDays(from, days - 1);
  const q = useQuery({ queryKey: [...queryKey, from, to], queryFn: () => fetchSlots(from, to) });

  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of q.data ?? []) {
      const d = fmt.isoDate(s.start);
      map.set(d, [...(map.get(d) ?? []), s]);
    }
    return map;
  }, [q.data]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-2">
        <Button variant="secondary" className="w-11 px-0" onClick={() => setFrom(addDays(from, -days))} disabled={from <= start0} aria-label={t('previousWeek')}>
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <p className="text-center font-bold tracking-[-0.02em]" aria-live="polite">
          {fmt.dateShort(from, locale)} – {fmt.dateShort(to, locale)}
        </p>
        <Button variant="secondary" className="w-11 px-0" onClick={() => setFrom(addDays(from, days))} aria-label={t('nextWeek')}>
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
      {q.isPending && <LoadingState rows={3} />}
      {q.isError && <ErrorState error={q.error} retry={() => q.refetch()} />}
      {q.data && byDay.size === 0 && (
        <EmptyState
          title={t('none')}
          description={t('noneHint')}
          action={
            <Button variant="secondary" size="sm" onClick={() => setFrom(addDays(from, days))}>
              {t('nextWeek')}
            </Button>
          }
        />
      )}
      {q.data && byDay.size > 0 && (
        <div className="grid gap-7">
          {[...byDay.entries()].map(([day, slots]) => (
            <fieldset key={day} className="min-w-0">
              <legend className="mb-2.5 text-lg font-bold tracking-[-0.02em]">{fmt.dayName(day, locale)}</legend>
              <div className={cx('grid gap-2', practitionerNames ? 'grid-cols-[repeat(auto-fill,minmax(9.75rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(5rem,1fr))]')}>
                {slots.map((s) => {
                  const selected = value?.start === s.start && value.practitionerId === s.practitionerId;
                  return (
                    <button
                      key={s.start + s.practitionerId}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChange(s)}
                      className={cx(
                        'tabular min-h-11 rounded-[1.375rem] px-4.5 text-left transition-colors',
                        practitionerNames ? 'py-1.5' : 'px-2 text-center',
                        selected ? 'bg-ink text-white' : 'bg-brand-50 hover:bg-brand-200',
                      )}
                    >
                      <span className="font-bold">{fmt.time(s.start)}</span>
                      {practitionerNames && <span className={cx('block truncate text-[0.8125rem] leading-tight', selected ? 'text-brand-200' : 'text-muted')}>{practitionerNames[s.practitionerId]}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}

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
      <div className="mb-4 flex items-center justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={() => setFrom(addDays(from, -days))} disabled={from <= start0} aria-label={t('previousWeek')}>
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <p className="text-sm font-medium" aria-live="polite">
          {fmt.date(from, locale)} – {fmt.date(to, locale)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => setFrom(addDays(from, days))} aria-label={t('nextWeek')}>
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
        <div className="space-y-5">
          {[...byDay.entries()].map(([day, slots]) => (
            <fieldset key={day}>
              <legend className="mb-2 text-sm font-semibold">{fmt.dateLong(day, locale)}</legend>
              <div className="flex flex-wrap gap-2">
                {slots.map((s) => {
                  const selected = value?.start === s.start && value.practitionerId === s.practitionerId;
                  return (
                    <button
                      key={s.start + s.practitionerId}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChange(s)}
                      className={cx(
                        'tabular rounded-lg border px-3 py-2 text-left text-sm transition',
                        selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white hover:border-brand-500',
                      )}
                    >
                      <span className="font-semibold">{fmt.time(s.start)}</span>
                      {practitionerNames && <span className={cx('block text-xs', selected ? 'text-brand-50' : 'text-muted')}>{practitionerNames[s.practitionerId]}</span>}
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

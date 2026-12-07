'use client';

import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';
import type { Page, PatientRow } from '@/lib/types';
import { Button, Input } from './ui';

export interface PickedPatient {
  id: string;
  name: string;
  birthDate: string;
  insuranceType: string;
}

/** Search-as-you-type combobox for patients (name, number or birth date). */
export function PatientPicker({ value, onChange }: { value: PickedPatient | null; onChange: (p: PickedPatient | null) => void }) {
  const t = useTranslations('patientPicker');
  const id = useId();
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => {
    const h = setTimeout(() => setDebounced(term.trim()), 250);
    return () => clearTimeout(h);
  }, [term]);
  const q = useQuery({ queryKey: ['patient-search', debounced], queryFn: () => api<Page<PatientRow>>('/patients', { query: { q: debounced, pageSize: 8 } }), enabled: debounced.length >= 2 });
  const items = q.data?.items ?? [];
  const pick = (p: PatientRow) => {
    onChange({ id: p.id, name: `${p.lastName}, ${p.firstName}`, birthDate: p.birthDate, insuranceType: p.insuranceType });
    setTerm('');
  };

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-brand-500 bg-brand-50 px-3 py-2">
        <div>
          <p className="font-medium">{value.name}</p>
          <p className="text-xs text-muted">{t('born', { date: fmt.birth(value.birthDate) })}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)} aria-label={t('clear')}><X className="size-4" aria-hidden /></Button>
      </div>
    );
  }
  const open = debounced.length >= 2 && term.length >= 2;
  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{t('label')}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open && items[active] ? `${id}-${items[active].id}` : undefined}
          aria-autocomplete="list"
          className="pl-9"
          placeholder={t('placeholder')}
          value={term}
          onChange={(e) => { setTerm(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter' && items[active]) { e.preventDefault(); pick(items[active]); }
          }}
        />
      </div>
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-white shadow-lg">
          {q.isFetching && items.length === 0 && <li className="px-3 py-2 text-sm text-muted">{t('searching')}</li>}
          {!q.isFetching && items.length === 0 && <li className="px-3 py-2 text-sm text-muted">{t('none')}</li>}
          {items.map((p, i) => (
            <li
              key={p.id}
              id={`${id}-${p.id}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(p); }}
              className={`cursor-pointer px-3 py-2 text-sm ${i === active ? 'bg-brand-50' : ''}`}
            >
              <span className="font-medium">{p.lastName}, {p.firstName}</span>
              <span className="ml-2 text-muted">{fmt.birth(p.birthDate)} · {p.patientNumber}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

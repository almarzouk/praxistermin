'use client';

import { BellRing } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

const QUEUE = [
  { number: 21, name: 'Yılmaz, Elif', wait: 18, room: 2 },
  { number: 22, name: 'Berg, Thomas', wait: 14, room: 1 },
  { number: 24, name: 'Hahn, Ute', wait: 9, room: 3 },
  { number: 25, name: 'Petrov, Ilja', wait: 5, room: 2 },
  { number: 26, name: 'Lange, Nora', wait: 3, room: 1 },
];

/** The same moment twice: names at the front desk, numbers only on the screen everybody can see. */
export function ScreenSample() {
  const t = useTranslations('home.screen');
  const [step, setStep] = useState(0);
  const at = (i: number) => QUEUE[(step + i) % QUEUE.length];
  const called = at(0);
  return (
    <article className="on-ink flex flex-col rounded-[2.75rem] bg-ink px-6 py-8 text-white sm:px-10 sm:py-10">
      <h3 className="text-[1.75rem] leading-[1.1] font-bold tracking-[-0.035em]">{t('title')}</h3>
      <p className="mt-3 text-[1.0625rem] text-daylight">{t('text')}</p>
      <div className="mt-7 grid flex-1 content-center justify-items-center rounded-[2rem] bg-brand-300 px-6 py-7 text-ink" aria-live="polite">
        <p className="font-semibold">{t('screen')}</p>
        <p key={called.number} className="pop tabular my-1 text-[7.5rem] leading-none font-bold tracking-[-0.06em]">{called.number}</p>
        <p className="text-xl font-bold tracking-tight">{t('room', { n: called.room })}</p>
      </div>
      <p className="mt-6 mb-2 text-[0.9375rem] font-semibold text-daylight">{t('desk')}</p>
      <ul className="grid gap-1">
        {[1, 2, 3].map((i) => at(i)).map((p) => (
          <li key={p.number} className="flex h-12 items-center gap-3 rounded-full bg-white/10 pr-5 pl-2">
            <span className="tabular grid h-8 w-12 place-items-center rounded-full bg-white font-bold text-ink">{p.number}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
            <span className="tabular text-sm">{t('waits', { n: p.wait })}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => setStep(step + 1)} className="mt-4 inline-flex h-13 items-center justify-center gap-2.5 rounded-full bg-sun font-semibold text-ink transition-colors hover:bg-white"><BellRing className="size-5" aria-hidden />{t('next')}</button>
    </article>
  );
}

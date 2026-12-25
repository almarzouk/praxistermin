'use client';

import { Mail } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DemoMessage } from '@/lib/types';

/** In the demo no e-mail leaves the server. The message the patient would get is shown here instead. */
export function DemoMailbox({ message }: { message?: DemoMessage | null }) {
  const t = useTranslations('public');
  if (!message) return null;
  const parts = message.body.split(/(https?:\/\/\S+)/g);
  return (
    <section aria-label={t('demoMailTitle')} className="mt-6 rounded-card bg-brand-100 p-6">
      <p className="mb-4 flex w-fit items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white">
        <Mail className="size-4" aria-hidden />
        {t('demoMailTitle')}
      </p>
      <p className="text-lg font-bold tracking-[-0.02em]">{message.subject}</p>
      <p className="mt-2 text-[0.9375rem] whitespace-pre-line">
        {parts.map((p, i) => {
          if (!/^https?:\/\//.test(p)) return p;
          let href = p;
          try {
            const u = new URL(p);
            href = u.pathname + u.search; // same app, keep it on this host
          } catch {
            /* keep */
          }
          return (
            <a key={i} href={href} className="font-medium break-all underline underline-offset-2">
              {p}
            </a>
          );
        })}
      </p>
      <p className="mt-4 text-sm text-muted">{t('demoMailNote')}</p>
    </section>
  );
}

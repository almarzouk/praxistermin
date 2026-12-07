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
    <section aria-label={t('demoMailTitle')} className="mt-6 rounded-card border border-dashed border-brand-500 bg-brand-50 p-5">
      <p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-brand-800 uppercase">
        <Mail className="size-4" aria-hidden />
        {t('demoMailTitle')}
      </p>
      <p className="font-semibold">{message.subject}</p>
      <p className="mt-2 text-sm whitespace-pre-line">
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
            <a key={i} href={href} className="font-medium break-all text-brand-700 underline">
              {p}
            </a>
          );
        })}
      </p>
      <p className="mt-3 text-xs text-muted">{t('demoMailNote')}</p>
    </section>
  );
}

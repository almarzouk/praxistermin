'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useProblemMessage, useToast } from './ui';

/** The demo password is public on purpose: these accounts are read-only in the API. */
export const DEMO_PASSWORD = 'PraxisTermin-Demo-2026';
export const DEMO_ACCOUNTS = [
  { email: 'demo.verwaltung@praxis-lindenhof.example', role: 'admin', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.empfang@praxis-lindenhof.example', role: 'mfa', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.arzt@praxis-lindenhof.example', role: 'arzt', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.verwaltung@ortho-nordstadt.example', role: 'admin', practice: 'Orthopädie Zentrum Nordstadt' },
] as const;

/** One push of the capsule signs you in. */
export function DemoLogins({ className }: { className?: string }) {
  const t = useTranslations('login');
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const msg = useProblemMessage();
  const [busy, setBusy] = useState<string | null>(null);

  async function go(email: string) {
    setBusy(email);
    try {
      await api('/auth/login', { method: 'POST', body: { email, password: DEMO_PASSWORD } });
      qc.clear();
      router.push('/app');
    } catch (e) {
      toast(msg(e), 'error');
      setBusy(null);
    }
  }

  return (
    <ul className={className ?? 'grid gap-3'}>
      {DEMO_ACCOUNTS.map((a) => (
        <li key={a.email}>
          <button type="button" className="push" onClick={() => go(a.email)} aria-busy={busy === a.email} disabled={!!busy}>
            <span className="push-knob" aria-hidden>
              {busy === a.email ? <Loader2 className="size-5 animate-spin" /> : <ChevronRight className="size-6" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[1.0625rem] leading-tight font-bold tracking-tight">{t(`roles.${a.role}`)}</span>
              <span className="mt-0.5 block truncate text-sm text-muted">{a.practice}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

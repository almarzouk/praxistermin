'use client';

import { useQueryClient } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, useProblemMessage, useToast } from './ui';

/** The demo password is public on purpose: these accounts are read-only in the API. */
export const DEMO_PASSWORD = 'PraxisTermin-Demo-2026';
export const DEMO_ACCOUNTS = [
  { email: 'demo.verwaltung@praxis-lindenhof.example', role: 'admin', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.empfang@praxis-lindenhof.example', role: 'mfa', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.arzt@praxis-lindenhof.example', role: 'arzt', practice: 'Hausarztpraxis am Lindenhof' },
  { email: 'demo.verwaltung@ortho-nordstadt.example', role: 'admin', practice: 'Orthopädie Zentrum Nordstadt' },
] as const;

export function DemoLogins({ compact }: { compact?: boolean }) {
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
    <ul className={compact ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2'}>
      {DEMO_ACCOUNTS.map((a) => (
        <li key={a.email}>
          <Button variant="secondary" className="h-auto w-full justify-between py-2.5 text-left" onClick={() => go(a.email)} loading={busy === a.email} disabled={!!busy}>
            <span className="flex w-full items-center justify-between gap-3">
            <span>
              <span className="block font-semibold">{t(`roles.${a.role}`)}</span>
              <span className="block text-xs font-normal text-muted">{a.practice}</span>
            </span>
            <LogIn className="size-4 text-brand-600" aria-hidden />
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DEMO } from '@/components/chrome';
import { WIDTH } from '@/lib/layout';
import { DEMO_PASSWORD, DemoLogins } from '@/components/demo-logins';
import { Alert, Button, Card, cx, Field, Input, useProblemMessage } from '@/components/ui';
import { useNow } from '@/components/viz';
import { api } from '@/lib/api';
import { fmt } from '@/lib/format';

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
type Form = z.infer<typeof schema>;

function LoginForm() {
  const t = useTranslations('login');
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const msg = useProblemMessage();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', body: values });
      qc.clear();
      const next = params.get('next');
      router.push(next && next.startsWith('/app') ? next : '/app');
    } catch (e) {
      setError(msg(e));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label={t('email')} error={formState.errors.email && t('emailInvalid')} required>
        {(p) => <Input {...p} type="email" autoComplete="username" {...register('email')} />}
      </Field>
      <Field label={t('password')} error={formState.errors.password && t('passwordRequired')} required>
        {(p) => <Input {...p} type="password" autoComplete="current-password" {...register('password')} />}
      </Field>
      <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting}>
        {t('submit')}
      </Button>
    </form>
  );
}

/** A practice day at arm's length: [start, length, look] in percent of the width. */
const TRACKS: [number, number, 'done' | 'room' | 'planned' | 'waiting' | 'missed'][][] = [
  [[-4, 14, 'done'], [11, 12, 'done'], [24, 10, 'done'], [35, 15, 'room'], [51.5, 9, 'waiting'], [61.5, 19, 'planned'], [82, 13, 'planned']],
  [[3, 17, 'done'], [21, 11, 'done'], [33, 9, 'missed'], [43, 8, 'room'], [54, 8, 'waiting'], [63, 15, 'planned'], [80, 24, 'planned']],
  [[-2, 21, 'done'], [20, 10, 'done'], [31, 18, 'room'], [50.5, 12, 'planned'], [63.5, 9, 'planned'], [78, 25, 'planned']],
];

export default function LoginPage() {
  const t = useTranslations('login');
  const now = useNow(5000);
  return (
    <div className="relative overflow-clip">
      <div className="lg-day" aria-hidden>
        {TRACKS.map((row, i) => (
          <div key={i}>{row.map(([left, width, look]) => <i key={left} data-look={look} style={{ left: `${left}%`, width: `${width}%` }} />)}</div>
        ))}
      </div>
      <div className="lg-hand" aria-hidden>{now !== null && <b>{fmt.time(new Date(now))}</b>}</div>
      <div className={cx(WIDTH, 'relative grid gap-6 pt-6 pb-10 lg:min-h-[46rem] lg:grid-cols-[27rem_minmax(0,1fr)] lg:content-center lg:gap-x-16')}>
        <Card className="self-center rounded-[2.75rem] px-7 py-8 shadow-float sm:px-10 sm:py-10">
          <h1 className="text-5xl leading-none font-bold tracking-[-0.045em]">{t('title')}</h1>
          <p className="mt-2 mb-7 text-[1.0625rem] text-muted">{t('lead')}</p>
          <Suspense>
            <LoginForm />
          </Suspense>
        </Card>
        {DEMO && (
          <section aria-labelledby="demo" className="on-ink max-w-[29rem] self-center justify-self-end rounded-[2.75rem] bg-ink p-5 text-white shadow-float max-lg:justify-self-stretch max-lg:max-w-none sm:p-7 lg:w-full">
            <div className="px-3 pt-2">
              <h2 id="demo" className="text-[1.75rem] leading-tight font-bold tracking-[-0.035em]">{t('demoTitle')}</h2>
              <p className="mt-1.5 mb-5 text-daylight">{t.rich('demoText', { password: () => <span className="whitespace-nowrap">{DEMO_PASSWORD}</span> })}</p>
            </div>
            <DemoLogins className="grid gap-2" />
            <p className="px-3 pt-5 pb-1 text-[0.9375rem] text-daylight">{t('demoNote')}</p>
          </section>
        )}
      </div>
    </div>
  );
}

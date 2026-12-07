'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { DEMO } from '@/components/chrome';
import { DEMO_PASSWORD, DemoLogins } from '@/components/demo-logins';
import { Alert, Button, Card, Field, Input, useProblemMessage } from '@/components/ui';
import { api } from '@/lib/api';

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

export default function LoginPage() {
  const t = useTranslations('login');
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-14 md:grid-cols-2">
      <Card className="p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{t('lead')}</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </Card>
      {DEMO && (
        <div>
          <h2 className="text-lg font-semibold">{t('demoTitle')}</h2>
          <p className="mt-1 mb-4 text-sm text-muted">{t('demoText', { password: DEMO_PASSWORD })}</p>
          <DemoLogins compact />
          <p className="mt-4 text-xs text-muted">{t('demoNote')}</p>
        </div>
      )}
    </div>
  );
}

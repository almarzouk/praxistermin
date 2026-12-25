'use client';

import { useTranslations } from 'next-intl';
import { Button, cx } from '@/components/ui';
import { BIG, WIDTH } from '@/lib/layout';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('common');
  return (
    <main id="main" role="alert" className={cx(WIDTH, 'grid min-h-[70vh] content-center justify-items-start')}>
      <h1 className={BIG}>{t('errorTitle')}</h1>
      <p className="mt-4 text-lg text-muted">{t('crashText')}</p>
      <Button size="lg" onClick={reset} className="mt-8">{t('retry')}</Button>
    </main>
  );
}

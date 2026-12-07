'use client';

import { useTranslations } from 'next-intl';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('common');
  return (
    <main id="main" role="alert" className="grid min-h-[70vh] place-items-center px-4 text-center">
      <div>
        <h1 className="text-2xl font-semibold">{t('errorTitle')}</h1>
        <p className="mt-2 text-muted">{t('crashText')}</p>
        <button onClick={reset} className="mt-6 rounded-lg bg-brand-600 px-4 py-2 font-medium text-white">{t('retry')}</button>
      </div>
    </main>
  );
}

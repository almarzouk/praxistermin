import { getTranslations } from 'next-intl/server';
import { Logo } from '@/components/chrome';
import { LinkButton } from '@/components/ui';
import { BIG, WIDTH } from '@/lib/layout';

export default async function NotFound() {
  const t = await getTranslations('common');
  return (
    <main id="main" className={`${WIDTH} flex min-h-[calc(100dvh-2rem)] flex-col`}>
      <div className="flex h-20 items-center"><Logo /></div>
      {/* A row of appointments with one gap: the page that is not there. */}
      <div className="mt-[6vh] flex h-24 items-stretch gap-2.5 rounded-full bg-white/50 p-3 sm:h-32" aria-hidden>
        <i className="flex-2 rounded-3xl bg-[#0c5a62]" />
        <i className="flex-1 rounded-3xl bg-[#0c5a62]" />
        <i className="grid flex-2 place-items-center rounded-3xl border-4 border-coral bg-white text-2xl font-bold not-italic sm:text-4xl">404</i>
        <i className="flex-1 rounded-3xl bg-brand-200" />
        <i className="flex-3 rounded-3xl bg-brand-200 max-sm:hidden" />
        <i className="flex-1 rounded-3xl bg-brand-200" />
      </div>
      <h1 className={`${BIG} mt-12`}>{t('notFoundTitle')}</h1>
      <p className="mt-4 text-lg text-muted">{t('notFoundText')}</p>
      <LinkButton href="/" size="lg" className="mt-8 self-start">{t('home')}</LinkButton>
    </main>
  );
}

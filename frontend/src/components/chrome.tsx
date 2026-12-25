'use client';

import { Languages } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { WIDTH } from '@/lib/layout';
import { cx } from './ui';

export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export function DemoBanner() {
  const t = useTranslations('chrome');
  if (!DEMO) return null;
  return (
    <div className="bg-ink px-4 py-1.5 text-center text-[0.8125rem] font-medium text-white print:hidden" role="note">
      {t('demoBanner')}
    </div>
  );
}

export function LocaleSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('chrome');
  const next = locale === 'de' ? 'en' : 'de';
  return (
    <button
      type="button"
      onClick={() => {
        document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
      className={cx('inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[0.9375rem] font-medium transition-colors hover:bg-white', className)}
      title={t('switchLanguage')}
      lang={next}
    >
      <Languages className="size-4" aria-hidden />
      {next === 'en' ? 'English' : 'Deutsch'}
    </button>
  );
}

/** Three appointments and the time hand: the practice day in the smallest possible size. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cx('size-10', className)} aria-hidden focusable="false">
      <rect width="40" height="40" rx="13" fill="#052f36" />
      <rect x="7" y="9" width="17" height="6" rx="3" fill="#6fd3c5" />
      <rect x="14" y="17" width="19" height="6" rx="3" fill="#fff" />
      <rect x="7" y="25" width="11" height="6" rx="3" fill="#ffc94d" />
      <rect x="20.2" y="4.5" width="5.6" height="31" rx="2.8" fill="#052f36" />
      <rect x="21.7" y="5.5" width="2.6" height="29" rx="1.3" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 rounded-full text-xl font-bold tracking-[-0.03em]">
      <Mark />
      PraxisTermin
    </Link>
  );
}

export function SiteFooter() {
  const t = useTranslations('chrome');
  return (
    <footer className="on-ink mt-24 bg-ink text-white print:hidden">
      <div className={cx(WIDTH, 'flex flex-wrap items-center justify-between gap-x-10 gap-y-5 py-9 text-[0.9375rem]')}>
        <p>© 2026 PraxisTermin · {t('footerNote')}</p>
        <nav aria-label={t('legalNav')} className="-mx-3.5 flex flex-wrap items-center gap-1">
          {([['/impressum', 'imprint'], ['/datenschutz', 'privacy'], ['/barrierefreiheit', 'accessibility']] as const).map(([href, key]) => (
            <Link key={href} href={href} className="inline-flex h-10 items-center rounded-full px-3.5 hover:bg-white/15">{t(key)}</Link>
          ))}
          <LocaleSwitcher className="hover:bg-white/15" />
        </nav>
      </div>
    </footer>
  );
}

export function PublicShell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const t = useTranslations('chrome');
  const login = usePathname() === '/login';
  return (
    <div className="flex min-h-screen flex-col">
      <header className={cx(WIDTH, 'flex h-20 items-center justify-between gap-3')}>
        <Logo />
        <div className="flex items-center gap-1">
          <LocaleSwitcher className={login ? undefined : 'hidden sm:inline-flex'} />
          {right ?? (!login && (
            <Link href="/login" className="inline-flex h-11 items-center rounded-full bg-white px-5 text-[0.9375rem] font-semibold transition-colors hover:bg-ink hover:text-white">
              <span className="hidden sm:inline">{t('staffLogin')}</span>
              <span className="sm:hidden">{t('staffLoginShort')}</span>
            </Link>
          ))}
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

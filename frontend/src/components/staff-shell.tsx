'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  BarChart3, Bell, Building2, CalendarDays, CalendarOff, ClipboardList, ExternalLink, Eye, LayoutDashboard, ListOrdered, LogOut, Megaphone, Menu, ShieldCheck, Stethoscope, Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { useLogout, useMe } from '@/lib/session';
import type { Role } from '@/lib/types';
import { LocaleSwitcher, Logo } from './chrome';
import { WIDTH } from '@/lib/layout';
import { cx, ErrorState, Select, Spinner, useToast } from './ui';
import { Sheet } from './viz';

const NAV: { href: string; key: string; icon: typeof LayoutDashboard; roles: Role[] }[] = [
  { href: '/app', key: 'dashboard', icon: LayoutDashboard, roles: ['admin', 'mfa', 'arzt'] },
  { href: '/app/mein-tag', key: 'myDay', icon: Stethoscope, roles: ['arzt'] },
  { href: '/app/kalender', key: 'calendar', icon: CalendarDays, roles: ['admin', 'mfa', 'arzt'] },
  { href: '/app/wartezimmer', key: 'waitingRoom', icon: ListOrdered, roles: ['admin', 'mfa', 'arzt'] },
  { href: '/app/patienten', key: 'patients', icon: Users, roles: ['admin', 'mfa', 'arzt'] },
  { href: '/app/warteliste', key: 'waitlist', icon: ClipboardList, roles: ['admin', 'mfa'] },
  { href: '/app/abwesenheiten', key: 'absences', icon: CalendarOff, roles: ['admin', 'mfa', 'arzt'] },
  { href: '/app/kommunikation', key: 'communication', icon: Bell, roles: ['admin', 'mfa'] },
  { href: '/app/recall', key: 'recall', icon: Megaphone, roles: ['admin'] },
  { href: '/app/berichte', key: 'reports', icon: BarChart3, roles: ['admin'] },
  { href: '/app/praxis', key: 'practice', icon: Building2, roles: ['admin'] },
  { href: '/app/verwaltung', key: 'admin', icon: ShieldCheck, roles: ['admin'] },
];

/** The bottom bar on phones. */
const QUICK: Record<Role, string[]> = {
  admin: ['dashboard', 'calendar', 'waitingRoom', 'patients'],
  mfa: ['dashboard', 'calendar', 'waitingRoom', 'patients'],
  arzt: ['dashboard', 'myDay', 'calendar', 'patients'],
};

export function StaffShell({ children }: { children: ReactNode }) {
  const t = useTranslations('nav');
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const logout = useLogout();
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const unauth = me.error instanceof ApiError && me.error.status === 401;
  useEffect(() => {
    if (unauth) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [unauth, router, pathname]);

  if (me.isPending || unauth) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner label={t('loading')} />
      </div>
    );
  }
  if (me.isError) return <ErrorState error={me.error} retry={() => me.refetch()} />;
  const u = me.data;
  const items = NAV.filter((n) => n.roles.includes(u.role));
  const isActive = (href: string) => (href === '/app' ? pathname === '/app' : pathname.startsWith(href));

  async function switchPractice(practiceId: string) {
    try {
      await api('/auth/switch-practice', { method: 'POST', body: { practiceId } });
      qc.clear();
      router.push('/app');
    } catch {
      toast(t('switchFailed'), 'error');
    }
  }

  const link = (href: string) =>
    cx('inline-flex h-11 items-center rounded-full px-[clamp(0.625rem,0.95vw,1.0625rem)] text-[0.9375rem] font-semibold whitespace-nowrap transition-colors', isActive(href) ? 'bg-ink text-white' : 'hover:bg-brand-100');
  const quick = QUICK[u.role].map((key) => items.find((n) => n.key === key)!);
  const initials = `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`;

  const practice = u.memberships.length > 1 ? (
    <label className="min-w-0">
      <span className="sr-only">{t('practice')}</span>
      <Select value={u.practiceId} onChange={(e) => switchPractice(e.target.value)} className="h-10 max-w-72 border-transparent font-semibold">
        {u.memberships.map((m) => (
          <option key={m.practiceId} value={m.practiceId}>{m.name}</option>
        ))}
      </Select>
    </label>
  ) : (
    <p className="truncate text-[0.9375rem] font-semibold">{u.practice?.name}</p>
  );
  const readOnly = u.isDemo && (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-sun px-3 text-[0.8125rem] font-semibold whitespace-nowrap">
      <Eye className="size-3.5" aria-hidden />
      {t('readOnly')}
    </span>
  );

  return (
    <div className="min-h-screen">
      <header className={cx(WIDTH, 'flex h-[4.75rem] items-center gap-4')}>
        <Logo href="/app" />
        <span className="hidden h-6 w-px bg-ink/25 md:block" aria-hidden />
        <div className="hidden min-w-0 items-center gap-3 md:flex">
          {practice}
          {readOnly}
        </div>
        <div className="ml-auto flex items-center gap-1">
          {u.practice && (
            <Link href={`/p/${u.practice.slug}`} target="_blank" className="hidden h-10 items-center rounded-full px-3.5 text-[0.9375rem] font-medium transition-colors hover:bg-white lg:inline-flex">
              {t('bookingPage')}
            </Link>
          )}
          <LocaleSwitcher className="hidden lg:inline-flex" />
          <Link href="/app/konto" aria-current={pathname === '/app/konto' ? 'page' : undefined} className="flex h-11 items-center gap-2.5 rounded-full p-1 transition-colors hover:bg-white lg:pr-4">
            <span className="grid size-9 place-items-center rounded-full bg-ink text-sm font-bold text-white" aria-hidden>{initials}</span>
            <span className="sr-only leading-tight lg:not-sr-only">
              <span className="block max-w-44 truncate text-[0.9375rem] font-semibold">{u.firstName} {u.lastName}</span>
              <span className="block text-[0.8125rem] text-muted">{t(`role.${u.role}`)}</span>
            </span>
          </Link>
          <button onClick={logout} className="hidden size-11 place-items-center rounded-full transition-colors hover:bg-white lg:grid" aria-label={t('logout')} title={t('logout')}>
            <LogOut className="size-5" aria-hidden />
          </button>
        </div>
      </header>

      <div className={cx(WIDTH, 'sticky top-3 z-40 hidden lg:block print:hidden')}>
        <nav aria-label={t('main')} className="rounded-full bg-white p-1.5 shadow-float">
          <ul className="flex items-center justify-between overflow-x-auto [scrollbar-width:none]">
            {items.map(({ href, key }) => (
              <li key={href}>
                <Link href={href} aria-current={isActive(href) ? 'page' : undefined} className={link(href)}>{t(key)}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <main id="main" className={cx(WIDTH, 'pt-6 pb-32 lg:pt-10 lg:pb-20')}>
        {children}
      </main>

      {/* Phones: the four pages used most, everything else one tap away. */}
      <nav aria-label={t('quick')} className="fixed inset-x-3 bottom-3 z-40 rounded-3xl bg-white p-1.5 shadow-float lg:hidden print:hidden">
        <ul className="grid grid-cols-5">
          {quick.map(({ href, key, icon: Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={isActive(href) ? 'page' : undefined} className={cx('flex h-14 flex-col items-center justify-center gap-1 rounded-[1.75rem] text-[0.6875rem] font-semibold', isActive(href) && 'bg-ink text-white')}>
                <Icon className="size-5" aria-hidden />
                {t(key)}
              </Link>
            </li>
          ))}
          <li>
            <button onClick={() => setOpen(true)} aria-expanded={open} className={cx('flex h-14 w-full flex-col items-center justify-center gap-1 rounded-[1.75rem] text-[0.6875rem] font-semibold', !quick.some((n) => isActive(n.href)) && 'bg-ink text-white')}>
              <Menu className="size-5" aria-hidden />
              {t('more')}
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('more')} close={t('closeMenu')} footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <LocaleSwitcher className="hover:bg-surface" />
          <button onClick={logout} className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[0.9375rem] font-semibold hover:bg-surface">
            <LogOut className="size-4" aria-hidden />
            {t('logout')}
          </button>
        </div>
      }>
        <div className="flex flex-wrap items-center gap-3 py-3">{practice}{readOnly}</div>
        <ul className="grid gap-1">
          {items.filter((n) => !quick.includes(n)).map(({ href, key, icon: Icon }) => (
            <li key={href}>
              <Link href={href} onClick={() => setOpen(false)} aria-current={isActive(href) ? 'page' : undefined} className={cx('flex h-13 items-center gap-3.5 rounded-full px-5 font-semibold', isActive(href) ? 'bg-ink text-white' : 'hover:bg-surface')}>
                <Icon className="size-5" aria-hidden />
                {t(key)}
              </Link>
            </li>
          ))}
          {u.practice && (
            <li>
              <Link href={`/p/${u.practice.slug}`} target="_blank" className="flex h-13 items-center gap-3.5 rounded-full px-5 font-semibold hover:bg-surface">
                <ExternalLink className="size-5" aria-hidden />
                {t('bookingPage')}
              </Link>
            </li>
          )}
        </ul>
      </Sheet>
    </div>
  );
}

/** Pages a role may not open show the same 403 state the API would answer with. */
export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const me = useMe();
  if (!me.data) return null;
  if (!roles.includes(me.data.role)) return <ErrorState error={new ApiError({ status: 403, code: 'forbidden' })} />;
  return <>{children}</>;
}

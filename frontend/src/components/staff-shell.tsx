'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  BarChart3, Bell, Building2, CalendarDays, CalendarOff, ClipboardList, Eye, LayoutDashboard, ListOrdered, LogOut, Menu, Megaphone, ShieldCheck, Stethoscope, UserCircle, Users, X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import { useLogout, useMe } from '@/lib/session';
import type { Role } from '@/lib/types';
import { LocaleSwitcher, Logo } from './chrome';
import { Badge, cx, ErrorState, Spinner, useToast } from './ui';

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

  const sidebar = (
    <nav aria-label={t('main')} className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo href="/app" />
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {items.map(({ href, key, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              onClick={() => setOpen(false)}
              aria-current={isActive(href) ? 'page' : undefined}
              className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive(href) ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-surface hover:text-ink')}
            >
              <Icon className="size-4.5" aria-hidden />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-3">
        <Link href="/app/konto" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface">
          <UserCircle className="size-8 text-slate-400" aria-hidden />
          <span className="min-w-0">
            <span className="block truncate font-medium">{u.firstName} {u.lastName}</span>
            <span className="block truncate text-xs text-muted">{t(`role.${u.role}`)}</span>
          </span>
        </Link>
        <button onClick={logout} className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface hover:text-ink">
          <LogOut className="size-4" aria-hidden />
          {t('logout')}
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-line bg-white lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button className="absolute top-4 right-3 rounded-md p-1" onClick={() => setOpen(false)} aria-label={t('closeMenu')}>
              <X className="size-5" aria-hidden />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur lg:px-8">
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(true)} aria-label={t('openMenu')} aria-expanded={open}>
            <Menu className="size-5" aria-hidden />
          </button>
          {u.memberships.length > 1 ? (
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">{t('practice')}</span>
              <select value={u.practiceId} onChange={(e) => switchPractice(e.target.value)} className="h-9 max-w-64 rounded-lg border border-line bg-white px-2 text-sm font-medium">
                {u.memberships.map((m) => (
                  <option key={m.practiceId} value={m.practiceId}>{m.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <p className="truncate text-sm font-semibold">{u.practice?.name}</p>
          )}
          {u.isDemo && (
            <Badge tone="amber" className="ml-1">
              <Eye className="size-3" aria-hidden />
              {t('readOnly')}
            </Badge>
          )}
          <div className="ml-auto flex items-center gap-2">
            {u.practice && (
              <Link href={`/p/${u.practice.slug}`} target="_blank" className="hidden text-sm text-brand-700 hover:underline sm:inline">
                {t('bookingPage')}
              </Link>
            )}
            <LocaleSwitcher />
          </div>
        </header>
        <main id="main" className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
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

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BIG, WIDTH } from '@/lib/layout';
import { cx } from './ui';

/** Frame of all patient pages: what this is on the left, what to do on the right. */
export function PublicPage({ practice, title, titleId, lead, aside, children }: { practice?: { name: string; href: string }; title: ReactNode; titleId?: string; lead?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className={cx(WIDTH, 'grid items-start gap-x-16 gap-y-8 pt-6 pb-8 sm:pt-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,46rem)]')}>
      <div className="min-w-0 lg:sticky lg:top-8">
        {practice && (
          <Link href={practice.href} className="mb-5 inline-flex min-h-10 max-w-full items-center gap-1 rounded-full bg-white py-1.5 pr-4.5 pl-2.5 text-[0.9375rem] font-semibold transition-colors hover:bg-brand-100">
            <ChevronLeft className="size-4 shrink-0" aria-hidden />
            {practice.name}
          </Link>
        )}
        <h1 id={titleId} tabIndex={titleId ? -1 : undefined} className={cx(BIG, 'hyphens-auto focus-visible:outline-none!')}>{title}</h1>
        {lead && <p className="mt-4 max-w-md text-[1.0625rem] text-muted">{lead}</p>}
        {aside}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Same frame while loading or when something went wrong. */
export function PublicState({ children }: { children: ReactNode }) {
  return <div className={cx(WIDTH, 'py-14')}><div className="max-w-3xl">{children}</div></div>;
}

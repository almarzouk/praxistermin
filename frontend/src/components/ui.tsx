'use client';

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AlertTriangle, ChevronLeft, Loader2, Lock, X } from 'lucide-react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';

/** Class names joined, with later Tailwind utilities winning over earlier ones. */
export const cx = (...v: ClassValue[]) => twMerge(clsx(v));

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-brand-600',
  // White on daylight, aqua inside white panels.
  secondary: 'bg-white text-ink hover:bg-brand-100 in-data-panel:bg-brand-50 in-data-panel:hover:bg-brand-100',
  ghost: 'text-ink hover:bg-brand-50',
  danger: 'bg-danger text-white hover:bg-red-800',
};
const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-5 text-[0.9375rem]', lg: 'h-14 px-7 text-base' };
const buttonBase = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors';

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }: ComponentProps<'button'> & { variant?: Variant; size?: keyof typeof sizes; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(buttonBase, 'disabled:cursor-not-allowed disabled:opacity-60', variants[variant], sizes[size], className)}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function LinkButton({ variant = 'primary', size = 'md', className, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: keyof typeof sizes }) {
  return <Link {...rest} className={cx(buttonBase, variants[variant], sizes[size], className)} />;
}

export function Card({ className, ...rest }: ComponentProps<'div'>) {
  return <div {...rest} data-panel className={cx('rounded-card bg-white', className)} />;
}

export function CardHeader({ title, action, description }: { title: ReactNode; action?: ReactNode; description?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-6 pt-5 pb-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {description && <p className="mt-0.5 text-[0.9375rem] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-3 inline-flex h-9 items-center gap-1 rounded-full bg-white pr-4 pl-2.5 text-sm font-semibold hover:bg-brand-100">
            <ChevronLeft className="size-4" aria-hidden />
            {back.label}
          </Link>
        )}
        <h1 className="text-[clamp(1.875rem,1.4rem+1.9vw,2.875rem)] leading-[1.05] font-bold tracking-[-0.035em]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-base text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const control =
  'w-full border-[1.5px] border-field bg-white text-[0.9375rem] text-ink placeholder:text-slate-400 hover:border-brand-600 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-200 aria-[invalid=true]:border-danger';

export function Field({ label, error, hint, children, required, className }: { label: ReactNode; error?: string; hint?: ReactNode; children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; required?: boolean }) => ReactNode; required?: boolean; className?: string }) {
  const id = useId();
  const describedBy = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
        {required && <span className="text-danger" aria-hidden> *</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy, required })}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input {...rest} className={cx(control, 'h-11 rounded-full px-4.5', className)} />;
}
export function Select({ className, ...rest }: ComponentProps<'select'>) {
  return <select {...rest} className={cx(control, 'select-chevron h-11 rounded-full pr-10 pl-4.5', className)} />;
}
export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea {...rest} className={cx(control, 'min-h-28 rounded-lg px-4.5 py-3', className)} />;
}

export function Checkbox({ label, description, className, ...rest }: ComponentProps<'input'> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <div className={cx('flex gap-3', className)}>
      <input id={id} type="checkbox" {...rest} className="mt-0.5 size-5 shrink-0 accent-brand-600" />
      <label htmlFor={id} className="text-[0.9375rem]">
        <span className="font-semibold">{label}</span>
        {description && <span className="mt-0.5 block text-muted">{description}</span>}
      </label>
    </div>
  );
}

const tones = {
  gray: 'bg-slate-100 text-slate-700',
  brand: 'bg-brand-200 text-ink',
  blue: 'bg-[#dfeaff] text-[#1f3f8f]',
  green: 'bg-[#d5f2e2] text-[#0a5a41]',
  amber: 'bg-[#ffe9ad] text-[#5a3b00]',
  red: 'bg-[#ffdcd5] text-[#8c2216]',
  purple: 'bg-[#ebe2ff] text-[#54309a]',
};
export type Tone = keyof typeof tones;
export function Badge({ tone = 'gray', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.8125rem] leading-none font-semibold whitespace-nowrap', tones[tone], className)}>{children}</span>;
}

/** Same colours as the practice day: white is planned, sun waits, aqua is in the room, petrol is finished, coral did not come. */
const statusLook: Record<string, string> = {
  pending: 'bg-white text-ink outline-[1.5px] -outline-offset-[1.5px] outline-dashed outline-field',
  confirmed: 'bg-brand-100 text-ink',
  arrived: 'bg-[#ffe9ad] text-[#5a3b00]',
  in_room: 'bg-brand-300 text-ink',
  done: 'bg-ink text-white',
  no_show: 'bg-[#ffdcd5] text-[#8c2216]',
  cancelled: 'bg-slate-100 text-slate-700',
};
export function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('status');
  return <Badge className={statusLook[status]}>{t(status as 'pending')}</Badge>;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </span>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  const t = useTranslations('common');
  return (
    <div role="status" aria-live="polite" className="space-y-3 py-2">
      <span className="sr-only">{t('loading')}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-2" aria-hidden>
          {[0, 1, 2].map((k) => (
            <span key={k} className="breathe h-11 rounded-full bg-white in-data-panel:bg-slate-100" style={{ flexGrow: [5, 2, 3, 4][(i * 2 + k) % 4], animationDelay: `${(i + k) * 120}ms` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {/* Three empty capsules: nothing in the pack. */}
      <span className="mb-4 flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-10 w-5 rounded-full border-2 border-dashed border-slate-300" />
        ))}
      </span>
      <p className="font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[0.9375rem] text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function useProblemMessage() {
  const t = useTranslations('errors');
  const locale = useLocale();
  return useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) {
        const known = t.has(e.code as 'generic');
        // The API writes specific German details (e.g. which date of a series is taken); generic codes are translated.
        const generic = ['validation_failed', 'internal_error', 'unauthorized', 'forbidden', 'not_found', 'too_many_requests', 'error'].includes(e.code);
        if (locale === 'de' && e.problem.detail && !generic) return e.problem.detail;
        if (known) return t(e.code as 'generic');
        return e.problem.detail ?? t('generic');
      }
      return t('network');
    },
    [t, locale],
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const t = useTranslations('common');
  const msg = useProblemMessage();
  const forbidden = error instanceof ApiError && error.status === 403;
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-full bg-white in-data-panel:bg-surface" aria-hidden>
        {forbidden ? <Lock className="size-6" /> : <AlertTriangle className="size-6 text-warning" />}
      </span>
      <p className="text-lg font-bold tracking-tight">{forbidden ? t('forbiddenTitle') : t('errorTitle')}</p>
      <p className="mt-1 max-w-sm text-[0.9375rem] text-muted">{msg(error)}</p>
      {retry && !forbidden && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={retry}>
          {t('retry')}
        </Button>
      )}
    </div>
  );
}

export function Alert({ tone = 'info', children, title }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; title?: ReactNode }) {
  const cls = { info: 'bg-brand-100 text-ink', warning: 'bg-[#fff0c7] text-[#523600]', danger: 'bg-[#ffe3dd] text-[#7d1d12]', success: 'bg-[#d5f2e2] text-[#084a36]' }[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('rounded-lg px-5 py-3.5 text-[0.9375rem]', cls)}>
      {title && <p className="mb-0.5 font-bold">{title}</p>}
      {children}
    </div>
  );
}

/** Accessible modal on top of the native <dialog> element (focus trap and Escape for free). */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations('common');
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      data-panel
      className={cx('m-auto w-[calc(100%-2rem)] rounded-3xl bg-white p-0 text-ink backdrop:bg-slate-900/50', wide ? 'max-w-3xl' : 'max-w-lg')}
    >
      {open && (
        <div>
          <div className="flex items-center justify-between gap-4 px-7 pt-6 pb-2">
            <h2 id={titleId} className="text-2xl font-bold tracking-tight">
              {title}
            </h2>
            <button onClick={onClose} className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-surface" aria-label={t('close')}>
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto px-7 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 px-7 pt-2 pb-7">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, danger, loading }: { open: boolean; onClose: () => void; onConfirm: () => void; title: ReactNode; children: ReactNode; confirmLabel: string; danger?: boolean; loading?: boolean }) {
  const t = useTranslations('common');
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[0.9375rem]">{children}</div>
    </Modal>
  );
}

// ----- toasts -----
interface Toast {
  id: number;
  text: string;
  tone: 'success' | 'error';
}
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'success') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, text, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-24 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col items-end gap-2 lg:bottom-6">
        {items.map((x) => (
          <div key={x.id} role={x.tone === 'error' ? 'alert' : 'status'} className={cx('pointer-events-auto rounded-3xl px-6 py-3.5 text-[0.9375rem] font-medium text-white shadow-float', x.tone === 'error' ? 'bg-danger' : 'bg-ink')}>
            {x.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ----- tables -----
export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[0.9375rem] [&_tbody_tr:last-child>td]:border-0 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-slate-50">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
export const Th = ({ className, ...rest }: ComponentProps<'th'>) => <th scope="col" {...rest} className={cx('border-b border-line px-2.5 py-3 text-sm font-medium whitespace-nowrap text-muted first:pl-5 last:pr-5 sm:px-4 sm:first:pl-6 sm:last:pr-6', className)} />;
export const Td = ({ className, ...rest }: ComponentProps<'td'>) => <td {...rest} className={cx('border-b border-line px-2.5 py-3.5 align-middle first:pl-5 last:pr-5 sm:px-4 sm:first:pl-6 sm:last:pr-6', className)} />;

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const t = useTranslations('common');
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label={t('pagination')} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 text-sm text-muted">
      <span>{t('pageOf', { page, pages, total })}</span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          {t('previous')}
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          {t('next')}
        </Button>
      </div>
    </nav>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-3xl bg-white p-1 in-data-panel:bg-surface">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cx('rounded-full px-4 py-2 text-sm font-semibold transition-colors', value === it.value ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: 'danger' | 'success' }) {
  return (
    <Card className="p-6">
      <p className="text-[0.9375rem] text-muted">{label}</p>
      <p className={cx('tabular mt-1 text-4xl leading-none font-bold tracking-[-0.035em]', tone === 'danger' && 'text-danger', tone === 'success' && 'text-success')}>{value}</p>
      {hint && <p className="mt-2 text-sm text-muted">{hint}</p>}
    </Card>
  );
}

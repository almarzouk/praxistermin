import type { ReactNode } from 'react';
import { BIG, WIDTH } from '@/lib/layout';

export function Prose({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`${WIDTH} grid gap-x-16 gap-y-8 pt-6 pb-8 sm:pt-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,46rem)]`}>
      <h1 className={`${BIG} hyphens-auto lg:sticky lg:top-8 lg:self-start`}>{title}</h1>
      <article data-panel className="min-w-0 rounded-card bg-white px-6 pt-4 pb-9 text-[1.0625rem] leading-relaxed sm:px-10 sm:pt-6 sm:pb-12 [&_a]:font-semibold [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-10 [&_h2]:mb-2 [&_h2]:text-2xl [&_h2]:leading-tight [&_h2]:font-bold [&_h2]:tracking-[-0.03em] [&_li]:mt-1.5 [&_li]:marker:text-brand-500 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </article>
    </div>
  );
}

export function FictionNote({ de }: { de: boolean }) {
  return (
    <p className="rounded-lg bg-[#fff0c7] px-5 py-4 text-base text-[#523600]">
      {de
        ? 'Dies ist ein Demonstrations- und Portfolio-Projekt. Die Praxen, Ärztinnen und Ärzte, Patientinnen und Patienten sowie alle Termine sind frei erfunden. Bitte geben Sie keine echten Gesundheitsdaten ein.'
        : 'This is a demonstration and portfolio project. All practices, doctors, patients and appointments are fictitious. Please do not enter real health data.'}
    </p>
  );
}

import type { ReactNode } from 'react';

export function Prose({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </article>
  );
}

export function FictionNote({ de }: { de: boolean }) {
  return (
    <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
      {de
        ? 'Dies ist ein Demonstrations- und Portfolio-Projekt. Die Praxen, Ärztinnen und Ärzte, Patientinnen und Patienten sowie alle Termine sind frei erfunden. Bitte geben Sie keine echten Gesundheitsdaten ein.'
        : 'This is a demonstration and portfolio project. All practices, doctors, patients and appointments are fictitious. Please do not enter real health data.'}
    </p>
  );
}

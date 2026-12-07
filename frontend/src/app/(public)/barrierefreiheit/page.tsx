import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Barrierefreiheit' };

export default async function Barrierefreiheit() {
  const de = (await getLocale()) === 'de';
  return de ? (
    <Prose title="Erklärung zur Barrierefreiheit">
      <p>PraxisTermin soll für alle Menschen nutzbar sein, auch mit Screenreader, nur mit Tastatur oder mit Vergrößerung. Ziel ist die Konformität mit WCAG 2.1 Stufe AA.</p>
      <h2>Was wir umgesetzt haben</h2>
      <ul>
        <li>Alle Funktionen sind per Tastatur bedienbar, der Fokus ist immer sichtbar, ein Link springt direkt zum Inhalt.</li>
        <li>Formularfelder haben sichtbare Beschriftungen, Fehler werden als Text am Feld genannt und vorgelesen.</li>
        <li>Farbkontraste erfüllen mindestens 4,5:1; Status wird nie nur über Farbe vermittelt.</li>
        <li>Die Wartezimmer-Anzeige nutzt große Schrift und kündigt neue Aufrufe für Screenreader an.</li>
        <li>Animationen werden reduziert, wenn das Betriebssystem es wünscht.</li>
        <li>Automatisierte Prüfungen mit axe laufen bei jeder Änderung in der CI.</li>
      </ul>
      <h2>Bekannte Einschränkungen</h2>
      <p>Die Wochenansicht des Kalenders ist auf kleinen Bildschirmen nur eingeschränkt nutzbar; dort steht die Tagesansicht als Liste zur Verfügung.</p>
      <h2>Feedback</h2>
      <p>Wenn Ihnen Barrieren auffallen, schreiben Sie bitte an barrierefreiheit@praxistermin.example.</p>
    </Prose>
  ) : (
    <Prose title="Accessibility statement">
      <p>PraxisTermin aims to be usable by everyone, including with a screen reader, keyboard only or magnification. The target is WCAG 2.1 level AA.</p>
      <h2>What we did</h2>
      <ul>
        <li>Everything works with a keyboard, focus is always visible, and a skip link jumps to the content.</li>
        <li>Form fields have visible labels; errors are named next to the field and announced.</li>
        <li>Colour contrast is at least 4.5:1; status is never shown by colour alone.</li>
        <li>The waiting room display uses large type and announces new calls to screen readers.</li>
        <li>Motion is reduced when the operating system asks for it.</li>
        <li>Automated axe checks run in CI on every change.</li>
      </ul>
      <h2>Known limitations</h2>
      <p>The calendar week view is limited on small screens; the day view offers a list instead.</p>
      <h2>Feedback</h2>
      <p>If you find a barrier, please write to barrierefreiheit@praxistermin.example.</p>
    </Prose>
  );
}

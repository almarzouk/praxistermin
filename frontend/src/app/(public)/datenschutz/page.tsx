import type { Metadata } from 'next';
import { getLocale } from 'next-intl/server';
import { FictionNote, Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Datenschutzerklärung' };

const DE = (
  <>
    <h2>1. Verantwortlicher</h2>
    <p>
      Verantwortlich für die Datenverarbeitung auf dieser Website ist die im Impressum genannte (fiktive) PraxisTermin Software GmbH. Für Termindaten der
      einzelnen Praxen ist jeweils die Praxis verantwortlich; PraxisTermin handelt für sie als Auftragsverarbeiter nach Art. 28 DSGVO.
    </p>
    <h2>2. Welche Daten wir bei einer Online-Terminbuchung verarbeiten</h2>
    <ul>
      <li>Vorname, Nachname, Geburtsdatum, Versicherungsart (gesetzlich, privat, Selbstzahler)</li>
      <li>E-Mail-Adresse und optional Mobilnummer</li>
      <li>Gewählte Terminart, Zeitpunkt, Ärztin oder Arzt sowie der Verlauf des Termins (z. B. bestätigt, erschienen, abgesagt)</li>
    </ul>
    <p>
      Wir fragen keine Diagnosen, Beschwerden oder Befunde ab. Freitextfelder sind bewusst nicht vorgesehen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO
      (Vertragsanbahnung) und, soweit sich aus der Terminart Rückschlüsse auf die Gesundheit ziehen lassen, Art. 9 Abs. 2 lit. h DSGVO in Verbindung mit § 22
      BDSG.
    </p>
    <h2>3. Erinnerungen und Recall nur mit Einwilligung</h2>
    <p>
      Terminerinnerungen per E-Mail oder SMS und Einladungen zu Vorsorge- oder Impfterminen (Recall) versenden wir nur, wenn Sie dafür ausdrücklich eingewilligt
      haben (Art. 6 Abs. 1 lit. a DSGVO). Jede Einwilligung wird mit Zeitpunkt und Textversion gespeichert. Sie können sie jederzeit über den Link in jeder
      Nachricht oder auf Ihrer Terminseite widerrufen. Ob eine Einwilligung vorliegt, wird unmittelbar vor jedem Versand erneut geprüft. Erinnerungen enthalten
      weder Terminart noch Fachrichtung.
    </p>
    <h2>4. Wartezimmer-Anzeige</h2>
    <p>Die Anzeige im Wartezimmer zeigt ausschließlich Aufrufnummern und Räume, niemals Namen.</p>
    <h2>5. Speicherdauer</h2>
    <p>
      Nicht bestätigte Online-Reservierungen werden nach zwei Stunden freigegeben. Abgeschlossene Termine werden nach der von der Praxis festgelegten Frist
      anonymisiert. Die Fristen und jeder Löschlauf werden protokolliert.
    </p>
    <h2>6. Cookies</h2>
    <p>
      Wir verwenden nur technisch notwendige Cookies: für die Anmeldung von Praxismitarbeitenden (httpOnly, nicht per JavaScript lesbar) und für die gewählte
      Sprache. Es gibt keine Analyse- oder Marketing-Cookies und keine Einbindung von Drittanbietern. Schriften werden lokal ausgeliefert.
    </p>
    <h2>7. Hosting</h2>
    <p>Die Anwendung wird auf einem Server in Deutschland betrieben. Die Verbindung ist per TLS verschlüsselt.</p>
    <h2>8. Ihre Rechte</h2>
    <p>
      Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18), Datenübertragbarkeit (Art. 20) und
      Widerspruch (Art. 21) sowie auf Beschwerde bei einer Aufsichtsbehörde, etwa der Landesbeauftragten für den Datenschutz Niedersachsen. Wenden Sie sich
      dazu bitte an Ihre Praxis; sie kann Ihre Daten in PraxisTermin vollständig exportieren oder löschen.
    </p>
  </>
);

const EN = (
  <>
    <h2>1. Controller</h2>
    <p>
      The (fictitious) PraxisTermin Software GmbH named in the legal notice is responsible for this website. Each practice is the controller for its
      appointment data; PraxisTermin acts as its processor under Art. 28 GDPR.
    </p>
    <h2>2. Data we process for an online booking</h2>
    <ul>
      <li>First name, last name, date of birth, insurance type (statutory, private, self-pay)</li>
      <li>Email address and, optionally, mobile number</li>
      <li>Chosen appointment type, time, doctor and the appointment history (e.g. confirmed, arrived, cancelled)</li>
    </ul>
    <p>
      We do not ask for diagnoses, symptoms or findings, and there are no free-text fields. The legal basis is Art. 6(1)(b) GDPR and, where the appointment type
      allows conclusions about health, Art. 9(2)(h) GDPR together with § 22 BDSG.
    </p>
    <h2>3. Reminders and recall only with consent</h2>
    <p>
      Reminders by email or SMS and invitations to check-ups or vaccinations (recall) are only sent with your explicit consent (Art. 6(1)(a) GDPR). Each consent
      is stored with time and text version, can be withdrawn at any time via the link in every message or on your appointment page, and is checked again right
      before each message is sent. Reminders never contain the appointment type or specialty.
    </p>
    <h2>4. Waiting room display</h2>
    <p>The waiting room screen shows call numbers and rooms only, never names.</p>
    <h2>5. Retention</h2>
    <p>Unconfirmed online reservations are released after two hours. Past appointments are anonymised after the period set by the practice. Every run is logged.</p>
    <h2>6. Cookies</h2>
    <p>Only technically necessary cookies are used: the staff sign-in (httpOnly) and your language choice. No analytics, no marketing, no third parties. Fonts are served locally.</p>
    <h2>7. Hosting</h2>
    <p>The application runs on a server in Germany. Connections are encrypted with TLS.</p>
    <h2>8. Your rights</h2>
    <p>
      You have the right of access, rectification, erasure, restriction, portability and objection (Art. 15–21 GDPR) and may complain to a supervisory
      authority. Please contact your practice; it can export or erase your data in PraxisTermin.
    </p>
  </>
);

export default async function Datenschutz() {
  const de = (await getLocale()) === 'de';
  return (
    <Prose title={de ? 'Datenschutzerklärung' : 'Privacy policy'}>
      <FictionNote de={de} />
      {de ? DE : EN}
    </Prose>
  );
}

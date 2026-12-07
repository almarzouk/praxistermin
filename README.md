# PraxisTermin

**Online-Terminbuchung, Wartezimmer und Recall für Arztpraxen in Deutschland.**
Patientinnen und Patienten buchen rund um die Uhr selbst, bestätigen per E-Mail-Link und verschieben oder sagen
ab, ohne ein Konto zu brauchen. Das Praxisteam plant im Tages- und Wochenkalender, sieht das Wartezimmer live,
verschickt Erinnerungen und lädt fällige Patientinnen und Patienten zu Vorsorge, Kontrolle oder Impfung ein.

> Portfolio-Projekt. Die Praxen, alle Personen, Termine und Daten sind frei erfunden.
> Bitte in der Demo keine echten Gesundheitsdaten eingeben.

**Live-Demo:** https://praxistermin.152-239-127-121.sslip.io — Ein-Klick-Anmeldung für jede Rolle auf der
Anmeldeseite, im Backend schreibgeschützt und jede Nacht um 03:20 Uhr (Berlin) zurückgesetzt.

*English summary at the end.*

## Der Kernablauf

```
Buchungsseite ─▶ Grund + Versicherung ─▶ freier Termin ─▶ Daten + Einwilligungen ─▶ Bestätigungslink per E-Mail
                                                                                          │
  Recall-Einladung ◀── Nachsorge         Wartezimmer-Anzeige ◀── Check-in ◀── Erinnerung ◀┘
                                                 │
                                        Aufruf durch Ärztin/Arzt ─▶ Termin erledigt ─▶ Berichte
```

Feste Regeln, die das Backend durchsetzt (nicht nur die Oberfläche):

- Ein Termin belegt Ärztin/Arzt, Raum und Gerät exklusiv. Doppelbuchungen verhindert ein `EXCLUDE`-Constraint in PostgreSQL, auch bei gleichzeitigen Anfragen.
- Freie Termine entstehen nur aus Sprechzeiten minus Abwesenheiten, Feiertagen, Blockern, Puffern und Tageskontingenten.
- Jede Praxis sieht nur ihre eigenen Daten: Row-Level Security in PostgreSQL zusätzlich zur Prüfung im Code.
- Absagen und Verschieben online nur bis zur Frist der Terminart, danach nur telefonisch.
- Erinnerungen und Recall nur mit aktiver Einwilligung; ein Widerruf gilt sofort. Nachrichten enthalten keine Diagnose oder Terminart.
- Demo-Zugänge dürfen nur lesen (HTTP 403 `demo_read_only`).

## Funktionen

| Bereich | Was es kann |
| --- | --- |
| Online-Buchung | Buchungsseite je Praxis, Terminarten mit Regeln (neu/bekannt, Versicherung, Vorlauf), Bestätigung per Link, Kalenderdatei (.ics), Verschieben, Absagen, Warteliste mit Angebotslink |
| Kalender | Tages- und Wochenansicht je Ärztin/Arzt, Termine anlegen, verschieben, Serien, Blocker, Mobilansicht |
| Wartezimmer | Check-in per Code oder am Empfang, Live-Spalten (erwartet, wartet, aufgerufen, fertig) per Server-Sent Events, Aufruf durch die Ärztin/den Arzt, Anzeige im Wartezimmer nur mit Aufrufnummern |
| Patientinnen und Patienten | Stammdaten, Einwilligungen mit Verlauf, Notizen, Duplikaterkennung und Zusammenführen |
| Abwesenheiten | Urlaub und Fortbildung, betroffene Termine gesammelt verschieben oder absagen |
| Kommunikation | Erinnerungsregeln, Vorlagen, Postausgang; in der Demo landen Nachrichten in einem sichtbaren Demo-Postfach |
| Recall | Kampagnen nach Zeit seit letztem Besuch, Einladungslinks, Rücklaufquote |
| Berichte | Auslastung, No-Show-Quote mit und ohne Erinnerung, Online-Anteil, Vorlaufzeit; jede Grafik auch als Tabelle |
| Verwaltung | Benutzer und Rollen, Audit-Protokoll, Datenauskunft (Art. 15) als JSON, Löschung/Anonymisierung (Art. 17), Aufbewahrungsfristen |

**Rollen:** Praxisverwaltung · Empfang (MFA) · Ärztin/Arzt. Ein Konto kann mehreren Praxen angehören. Es gibt bewusst keinen Plattform-Superadmin.

## Technik

- **API:** NestJS 12 (ESM), Drizzle ORM, PostgreSQL 16 (Row-Level Security, `EXCLUDE USING gist`, `citext`), pg-boss für Jobs (Erinnerungen, Recall, Aufbewahrung, Demo-Reset), luxon mit `Europe/Berlin`, OpenAPI aus dem Code, Fehler nach RFC 9457
- **Web:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, TanStack Query, React Hook Form + zod, next-intl (Deutsch zuerst, Englisch), Typen aus der OpenAPI-Datei
- **Sicherheit:** Argon2id, httpOnly-Cookies (Access 15 min, Refresh mit Rotation und Wiederverwendungserkennung), Origin-Prüfung gegen CSRF, Rate-Limits, Helmet, CSP in Caddy, einmalige Buchungs-Tokens (nur als Hash gespeichert)
- **Qualität:** Unit-Tests (Slot-Engine, Feiertage) und Integrationstests mit Vitest gegen echtes PostgreSQL, Playwright mit axe (WCAG 2.1 AA), oxlint, ESLint, `npm audit`
- **Betrieb:** zwei Container (non-root), geteiltes Caddy mit HTTPS und PostgreSQL, tägliches Backup

Zahlen: 43 Tabellen, 126 Endpunkte, 32 Seiten, 3 Rollen, 2 Praxen mit 22 Mitarbeiterkonten, 600 Patientinnen und Patienten, rund ein Jahr Termine.

```
api/        NestJS-API: src/ (auth, scheduling, appointments, waiting-room, recall, privacy, …), drizzle/ Migrationen, test/ Integrationstests
frontend/   Next.js: (public) Buchung und Pflichtseiten, app/ Praxisbereich, anzeige/ Wartezimmer-Anzeige; e2e/ Playwright
deploy/     Compose-Datei, Caddy-Site, Beispiel-.env
docs/       Architektur, Datenschutz, AVV-Vorlage, Betrieb
```

## Lokal starten

Voraussetzungen: Node 24 und PostgreSQL 16. Eine eigene Rolle (ohne Superuser) und Datenbank anlegen und darin
`CREATE EXTENSION citext; CREATE EXTENSION btree_gist;` als Superuser ausführen. Dann:

```bash
cd api
cp .env.example .env              # Werte eintragen, .env bleibt lokal
npm ci && npm run build
node --env-file=.env dist/cli.js migrate
node --env-file=.env dist/cli.js seed      # --small für einen schnellen, kleinen Datensatz
node --env-file=.env dist/main.js          # API auf :4320, OpenAPI unter /api/docs

cd ../frontend
cp .env.example .env.local
npm ci && npm run dev                      # Web auf :3320
```

## Tests

```bash
cd api && npm test                                     # Unit-Tests
cd api && TEST_DATABASE_URL=… npm run test:e2e        # Integrationstests gegen eine eigene Testdatenbank
cd frontend && npm run build && E2E_STAFF_PASSWORD=… npx playwright test
```

Playwright deckt die Online-Buchung von Anfang bis Absage ab, den Ablauf am Empfang, die Zugriffsgrenzen
(ohne Anmeldung, Demo-Schreibschutz, Rollen, fremde Praxis, fremder Origin) und axe-Prüfungen auf allen Hauptseiten.
Die CI (GitHub Actions) führt alles bei jedem Push aus, mit einer App-Rolle ohne Superuser, damit Row-Level Security greift.

## Datenschutz

Datenschutz durch Technikgestaltung: Datenminimierung bei der Buchung, getrennte Einwilligungen je Zweck und Kanal,
neutrale Nachrichten ohne Gesundheitsangaben, Audit-Protokoll für jeden Zugriff auf Patientendaten, Auskunft und
Löschung per Klick, konfigurierbare Aufbewahrungsfristen. Details in [docs/datenschutz.md](docs/datenschutz.md),
eine Vorlage zur Auftragsverarbeitung in [docs/avv-vorlage.md](docs/avv-vorlage.md).

---

## English summary

PraxisTermin is an appointment platform for German medical practices: 24/7 online booking with e-mail
confirmation and self-service rescheduling, a day/week calendar, a live waiting room (Server-Sent Events) with a
public display that shows call numbers only, consent-based reminders, recall campaigns, reports and GDPR tools.
Built with NestJS 12, Drizzle and PostgreSQL 16 (row-level security, exclusion constraints against double booking)
and a Next.js 16 frontend in German and English. Tested with Vitest against a real database and Playwright with
axe (WCAG 2.1 AA). The live demo offers one-click read-only logins for every role and resets nightly.
All data is synthetic.

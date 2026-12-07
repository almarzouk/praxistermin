# Architektur

## Überblick

```
Browser ──HTTPS──▶ Caddy ──/api/*──▶ NestJS-API ──▶ PostgreSQL 16
                     └──────────────▶ Next.js (SSR + Client)
```

Ein Origin für Web und API: Caddy leitet `/api/*` direkt an die API, alles andere an Next.js. Dadurch bleiben die
Auth-Cookies first-party (`SameSite=Lax`, `httpOnly`, `Secure`), und es braucht kein CORS.

## API (NestJS)

| Modul | Aufgabe |
| --- | --- |
| `auth` | Login, Refresh mit Rotation und Wiederverwendungserkennung, Praxiswechsel, Passwort ändern |
| `practice` | Praxis, Standorte, Ärztinnen/Ärzte, Sprechzeiten, Räume, Geräte, Feiertage, Anzeigen, Benutzer |
| `appointment-types` | Terminarten mit Buchungsregeln, Zuordnung zu Ärztinnen/Ärzten, Tageskontingente |
| `scheduling` | Slot-Engine: Sprechzeiten minus Abwesenheiten, Feiertage, Blocker, belegte Termine, Puffer und Kontingente |
| `appointments` | Kalender, Anlegen, Serien, Verschieben, Status, Abwesenheiten, Erinnerungen |
| `public` | Buchungsseite ohne Konto: Slots, Buchung, Bestätigung, Verwalten per Token, Warteliste, Recall-Links |
| `waiting-room` | Check-in, Warteschlange, Aufruf, Server-Sent Events für Praxisteam und Anzeige |
| `waitlist`, `recall`, `notifications` | Warteliste mit Angeboten, Recall-Kampagnen, Postausgang mit Vorlagen und Regeln |
| `reports` | Kennzahlen per SQL-Aggregation |
| `privacy` | Datenauskunft, Löschung/Anonymisierung, Einwilligungstexte, Aufbewahrungsfristen, Audit |
| `seed` | Demo-Welt und nächtlicher Demo-Reset |

Querschnitt:

- **Mandantentrennung doppelt:** Jede Anfrage läuft in einer Transaktion mit `set_config('app.practice_id', …)`;
  Policies mit `FORCE ROW LEVEL SECURITY` filtern jede Tabelle. Die App-Rolle ist kein Superuser und hat kein `BYPASSRLS`.
  Praxisübergreifende Jobs laufen bewusst in einer eigenen Systemtransaktion (`app.system`).
- **Keine Doppelbuchung:** Jeder Termin belegt Ressourcen (Ärztin/Arzt, Raum, Gerät) in `appointment_resources`.
  `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (active)` verhindert Überschneidungen auch bei
  gleichzeitigen Anfragen; Konflikte meldet die API als `409`.
- **Zeitzonen:** Speicherung in `timestamptz`, Berechnung der Sprechzeiten mit luxon in `Europe/Berlin`
  (Sommerzeitwechsel ist durch Unit-Tests abgedeckt).
- **Jobs:** pg-boss in derselben Datenbank (Erinnerungen, Recall, Aufbewahrung, Demo-Simulation, Demo-Reset).
  Kein Redis nötig.
- **Fehler:** RFC 9457 Problem Details mit stabilem `code`, den das Frontend übersetzt.
- **Rechte:** `@Roles(...)` und ein globaler Guard. Demo-Konten werden im selben Guard für jede nicht lesende Methode abgewiesen.

## Frontend (Next.js)

- App Router mit drei Bereichen: `(public)` Buchung und Pflichtseiten, `app/` Praxisbereich, `anzeige/` Wartezimmer-Anzeige.
- Daten per TanStack Query gegen die API; Formulare mit React Hook Form und zod; Typen aus `openapi.json`.
- Sprache aus Cookie, Standard Deutsch; Datums- und Zahlenformate `de-DE`, Zeitzone Europe/Berlin.
- Barrierefreiheit: Skip-Link, sichtbarer Fokus, echte Formular-Labels, `aria-live` für Statusmeldungen,
  Diagramme zusätzlich als Tabelle, `prefers-reduced-motion`.

## Wichtige Entscheidungen

| Entscheidung | Warum |
| --- | --- |
| Drizzle statt Prisma | SQL-nah, Constraints und RLS als handgeschriebene Migration, keine Engine-Binärdatei |
| pg-boss statt BullMQ | Eine Datenbank weniger; Jobs transaktional neben den Daten |
| SSE statt WebSocket | Ein Kanal in eine Richtung genügt, läuft durch Caddy ohne Zusatz |
| Buchung ohne Patientenkonto | Weniger Hürden und weniger Daten; Verwaltung per einmaligem Link (nur Hash gespeichert) |
| Anzeige nur mit Aufrufnummern | Keine Namen im Wartezimmer (Art. 9 DSGVO) |

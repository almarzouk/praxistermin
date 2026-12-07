# Datenschutz (DSGVO) – Umsetzung im System

PraxisTermin verarbeitet Termindaten einer Arztpraxis. Schon die Tatsache eines Arzttermins kann ein Gesundheitsdatum
nach Art. 9 DSGVO sein. Das System ist deshalb auf Datenminimierung und Nachvollziehbarkeit ausgelegt.
Diese Seite beschreibt die technische Umsetzung; sie ersetzt keine Rechtsberatung.

## Rollen

- **Verantwortliche:** die Arztpraxis.
- **Auftragsverarbeiter:** der Betreiber von PraxisTermin (Vorlage: [avv-vorlage.md](avv-vorlage.md)).

## Datenminimierung

- Online-Buchung verlangt nur Name, Geburtsdatum, Versicherungsart und einen Kontaktweg. Ein Freitext ist optional und wird als solcher gekennzeichnet.
- Kein Patientenkonto, kein Passwort. Verwaltung per einmaligem, zufälligem Link; gespeichert wird nur ein SHA-256-Hash.
- E-Mails und SMS nennen weder Terminart noch Fachrichtung oder Grund, nur Praxis, Datum und Uhrzeit.
- Die Wartezimmer-Anzeige zeigt nur Aufrufnummern und Räume, keine Namen.

## Einwilligungen

- Getrennt nach Zweck (Erinnerung, Recall) und Kanal (E-Mail, SMS), freiwillig und ohne Voreinstellung.
- Jede Erteilung und jeder Widerruf wird mit Version des Einwilligungstextes, Zeitpunkt und Quelle gespeichert.
- Widerruf ist jederzeit über den Terminlink möglich und gilt sofort; geplante Nachrichten werden nicht mehr versandt.

## Betroffenenrechte

- **Auskunft (Art. 15):** Export aller Daten einer Person als JSON aus der Verwaltung.
- **Löschung (Art. 17):** Anonymisierung der Person; Termine bleiben als statistische Hülle ohne Personenbezug.
  Gesetzliche Aufbewahrungspflichten (z. B. § 630f BGB für die Behandlungsdokumentation) betreffen das Praxisverwaltungssystem, nicht die Terminplanung.
- **Berichtigung (Art. 16):** Bearbeitung der Stammdaten durch das Praxisteam.

## Aufbewahrung

Konfigurierbare Fristen je Datenart (Termine, Nachrichten, Audit-Ereignisse, Buchungs-Tokens, Warteliste, Patientinnen
und Patienten ohne Termin). Ein nächtlicher Job löscht oder anonymisiert abgelaufene Daten und protokolliert die Anzahl.

## Technische und organisatorische Maßnahmen (Auszug)

| Bereich | Maßnahme |
| --- | --- |
| Zugriff | Rollen (Verwaltung, Empfang, Ärztin/Arzt), Prüfung im Backend, Row-Level Security je Praxis |
| Authentisierung | Argon2id, kurze Access-Tokens, Refresh-Rotation mit Wiederverwendungserkennung, Rate-Limit beim Login |
| Übertragung | Ausschließlich HTTPS (HSTS), Cookies `Secure` + `httpOnly` + `SameSite=Lax`, Origin-Prüfung |
| Protokollierung | Audit-Ereignis bei Ansehen, Ändern, Export und Löschung von Patientendaten |
| Verfügbarkeit | Tägliches Datenbank-Backup, 7 Tage aufbewahrt |
| Trennung | Eigene Datenbankrolle ohne Superuser je Anwendung; Demo-Daten sind vollständig synthetisch |

## Demo-Umgebung

Alle Praxen, Personen und Termine der Demo sind erfunden. Demo-Konten sind im Backend schreibgeschützt, die Daten werden
jede Nacht neu erzeugt. Nachrichten werden nicht versandt, sondern im sichtbaren Demo-Postfach angezeigt.

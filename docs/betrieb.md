# Betrieb

## Aufbau auf dem Server

- Geteilte Infrastruktur unter `/opt/infra`: Caddy (HTTPS, Sites in `caddy/sites/*.caddy`) und PostgreSQL 16 im Docker-Netz `edge`.
- PraxisTermin unter `/opt/praxistermin`: `compose.yml` (Kopie von `deploy/compose.yml`), `.env` (chmod 600), Quellcode in `src/`.
- Eigene Datenbankrolle `praxistermin` ohne Superuser und ohne `BYPASSRLS`; Erweiterungen `citext` und `btree_gist` legt der Superuser einmalig an.

## Erstinstallation

```bash
# als Superuser in der geteilten Datenbank
CREATE ROLE praxistermin LOGIN PASSWORD '…';
CREATE DATABASE praxistermin OWNER praxistermin;
\c praxistermin
CREATE EXTENSION citext; CREATE EXTENSION btree_gist;

# auf dem Server
cd /opt/praxistermin
docker compose build && docker compose up -d     # migriert beim Start
docker compose run --rm --no-deps api node dist/cli.js seed
```

Caddy-Site aus `deploy/praxistermin.caddy` mit echtem Hostnamen nach `/opt/infra/caddy/sites/` kopieren und
`docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile` ausführen.

## Aktualisieren

```bash
git archive --format=tar.gz HEAD | ssh server 'rm -rf /opt/praxistermin/src && mkdir -p /opt/praxistermin/src && tar -xz -C /opt/praxistermin/src'
ssh server 'cd /opt/praxistermin && docker compose build && docker compose up -d'
```

## Jobs (pg-boss, Zeitzone Europe/Berlin)

| Job | Zeitpunkt |
| --- | --- |
| Erinnerungen | alle 10 Minuten |
| Unbestätigte Online-Buchungen verfallen lassen | alle 5 Minuten |
| Warteliste: Angebote ablaufen lassen | alle 10 Minuten |
| Tageskennzahlen | 00:15 |
| Demo-Reset (nur `DEMO_MODE=true`) | `DEMO_RESET_CRON`, Standard 03:20 |
| Aufbewahrungsfristen | 03:40 |
| Demo-Simulation im Wartezimmer (nur Demo) | alle 5 Minuten während der Sprechzeiten |

## Backup

Das geteilte Skript `/opt/infra/backup-postgres.sh` sichert jede Anwendungsdatenbank täglich mit `pg_dump -Fc`
nach `/var/backups/pg` und hält 7 Tage vor. Wiederherstellen:

```bash
docker compose -f /opt/infra/compose.yml exec -T postgres pg_restore -U postgres -d praxistermin --clean < praxistermin-YYYYMMDD-HHMM.dump
```

## Prüfen

- `GET /api/v1/health` liefert `{"status":"ok"}`, wenn die Datenbank erreichbar ist.
- `docker compose logs -f api` zeigt Jobs und Fehler.

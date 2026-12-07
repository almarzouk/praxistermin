#!/bin/sh
# Creates a non-superuser application role and a database owned by it.
# Extensions need a superuser, so they are created here once.
set -eu
DB="$1"
psql -h localhost -U postgres -v ON_ERROR_STOP=1 <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'pt_app') THEN
    CREATE ROLE pt_app LOGIN PASSWORD 'pt_app';
  END IF;
END \$\$;
CREATE DATABASE $DB OWNER pt_app;
SQL
psql -h localhost -U postgres -d "$DB" -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS citext; CREATE EXTENSION IF NOT EXISTS btree_gist;"

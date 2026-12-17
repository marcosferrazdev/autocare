#!/bin/sh
set -eu

: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
if [ "${#APP_DB_PASSWORD}" -lt 32 ]; then
  echo 'APP_DB_PASSWORD must contain at least 32 characters.' >&2
  exit 1
fi

# Runs only for a fresh PGDATA. No schema creation, migration, seed, or user reset.
# psql reads the password from its environment, not from command-line arguments.
psql --no-psqlrc --set=ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv app_password APP_DB_PASSWORD
CREATE ROLE rodanexo_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
REVOKE ALL ON DATABASE rodanexo FROM PUBLIC;
GRANT CONNECT ON DATABASE rodanexo TO rodanexo_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO rodanexo_app;
SQL

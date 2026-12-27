#!/usr/bin/env bash
# Smart Return Ride — PostgreSQL + PostGIS Restore Script (Linux/macOS)
# Usage: ./restore-db.sh /path/to/srr_smart_return_ride_20261129T120000Z.dump
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <backup-dump-file>" >&2
  exit 1
fi

BACKUP_FILE="$1"
CONTAINER_NAME="${POSTGRES_CONTAINER:-}"
DB_NAME="${POSTGRES_DB:-smart_return_ride}"
DB_USER="${POSTGRES_USER:-srr_admin}"

if [[ ! -f "${BACKUP_FILE}" ]]; then
  echo "ERROR: Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

if [[ -f "${BACKUP_FILE}.sha256" ]]; then
  echo "Verifying SHA-256 checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

if [[ "${FORCE_RESTORE:-false}" != "true" ]]; then
  read -r -p "WARNING: This will overwrite objects in '${DB_NAME}'. Continue? [y/N] " confirm
  if [[ "${confirm}" != "y" && "${confirm}" != "Y" ]]; then
    echo "Restore aborted."
    exit 0
  fi
fi

echo "[$(date -u +%FT%TZ)] Restoring '${BACKUP_FILE}' into '${DB_NAME}'..."

if [[ -n "${CONTAINER_NAME}" ]]; then
  docker exec -i -e PGPASSWORD="${PGPASSWORD:-}" "${CONTAINER_NAME}" \
    psql -U "${DB_USER}" -d "${DB_NAME}" -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
  docker exec -i -e PGPASSWORD="${PGPASSWORD:-}" "${CONTAINER_NAME}" \
    pg_restore -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists --no-owner --no-acl < "${BACKUP_FILE}"
elif [[ -n "${DATABASE_URL:-}" ]]; then
  psql "${DATABASE_URL}" -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
  pg_restore --dbname="${DATABASE_URL}" --clean --if-exists --no-owner --no-acl "${BACKUP_FILE}"
else
  psql -h "${PGHOST:-127.0.0.1}" -p "${PGPORT:-5432}" -U "${DB_USER}" -d "${DB_NAME}" \
    -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
  pg_restore -h "${PGHOST:-127.0.0.1}" -p "${PGPORT:-5432}" -U "${DB_USER}" -d "${DB_NAME}" \
    --clean --if-exists --no-owner --no-acl "${BACKUP_FILE}"
fi

echo "[$(date -u +%FT%TZ)] Restore completed successfully."

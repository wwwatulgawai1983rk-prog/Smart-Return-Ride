#!/usr/bin/env bash
# Smart Return Ride — PostgreSQL + PostGIS Automated Backup Script (Linux/macOS)
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/smart-return-ride}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-}"
DB_NAME="${POSTGRES_DB:-smart_return_ride}"
DB_USER="${POSTGRES_USER:-srr_admin}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/srr_${DB_NAME}_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -u +%FT%TZ)] Starting backup of database '${DB_NAME}'..."

if [[ -n "${CONTAINER_NAME}" ]]; then
  docker exec -e PGPASSWORD="${PGPASSWORD:-}" "${CONTAINER_NAME}" \
    pg_dump -U "${DB_USER}" -d "${DB_NAME}" -Fc --no-owner --no-acl > "${BACKUP_FILE}"
elif [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump "${DATABASE_URL}" -Fc --no-owner --no-acl -f "${BACKUP_FILE}"
else
  pg_dump -h "${PGHOST:-127.0.0.1}" -p "${PGPORT:-5432}" -U "${DB_USER}" -d "${DB_NAME}" \
    -Fc --no-owner --no-acl -f "${BACKUP_FILE}"
fi

# Verify non-empty archive & generate checksum
if [[ ! -s "${BACKUP_FILE}" ]]; then
  echo "ERROR: Backup file is empty: ${BACKUP_FILE}" >&2
  exit 1
fi
sha256sum "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"

# Optional off-site upload (uncomment if AWS CLI or gsutil is configured)
# aws s3 cp "${BACKUP_FILE}" "s3://${S3_BACKUP_BUCKET}/postgres/"
# aws s3 cp "${BACKUP_FILE}.sha256" "s3://${S3_BACKUP_BUCKET}/postgres/"

# Prune old backups beyond retention window
find "${BACKUP_DIR}" -type f \( -name "*.dump" -o -name "*.sha256" \) -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] Backup completed: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"

#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

DB_FILE="${BACKUP_DIR}/studycircle_db_${TIMESTAMP}.sqlite"
WA_FILE="${BACKUP_DIR}/studycircle_whatsapp_${TIMESTAMP}.tar.gz"

echo "Backing up SQLite database safely..."
docker compose exec -T web sqlite3 /app/data/studycircle.db ".backup '/tmp/backup.sqlite'"
docker compose cp web:/tmp/backup.sqlite "$DB_FILE"
docker compose exec -T web rm -f /tmp/backup.sqlite

echo "Backing up WhatsApp auth session volume..."
docker compose exec -T whatsapp-bot tar -czf - -C /app auth_info > "$WA_FILE"

echo "Backup complete:"
echo "  SQLite DB: $DB_FILE"
echo "  WhatsApp:  $WA_FILE"

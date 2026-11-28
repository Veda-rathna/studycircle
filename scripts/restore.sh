#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-db-backup.sqlite> [path-to-whatsapp-backup.tar.gz]"
  exit 1
fi

DB_FILE="$1"
WA_FILE="${2:-}"

echo "Restoring SQLite database from ${DB_FILE}..."
docker compose stop web
docker compose cp "$DB_FILE" web:/app/data/studycircle.db
docker compose start web

if [ -n "$WA_FILE" ] && [ -f "$WA_FILE" ]; then
  echo "Restoring WhatsApp session from ${WA_FILE}..."
  docker compose exec -T whatsapp-bot tar -xzf - -C /app < "$WA_FILE"
  docker compose restart whatsapp-bot
fi

echo "Restore complete."

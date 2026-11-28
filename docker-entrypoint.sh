#!/bin/sh
set -e

mkdir -p /app/data

echo "Applying SQLite migrations..."
node prisma/migrate-sqlite.cjs

echo "Running idempotent database seed..."
node prisma/seed.cjs

echo "Starting StudyCircle web application..."
exec node server.js

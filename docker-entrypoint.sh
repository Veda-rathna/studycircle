#!/bin/sh
set -e

mkdir -p /app/data

echo "Applying SQLite schema migrations..."
npx prisma migrate deploy || npx prisma db push --skip-generate

echo "Running idempotent database seed..."
npx tsx prisma/seed.ts

echo "Starting StudyCircle web application..."
exec node server.js

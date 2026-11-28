# StudyCircle

**StudyCircle** is a self-hostable, private study accountability and medical lecture tracking platform built for a cohort of medical students preparing with **Arise Recorded Lectures**.

It uses **SQLite** on a persistent volume for zero-maintenance, single-command deployment alongside a standalone WhatsApp reminder service.

---

## Architecture

- **Web App (`/`)**: Next.js (App Router), React, TypeScript, Tailwind CSS, Recharts, NextAuth (Credentials + JWT with live DB active-user check), and Prisma ORM (`sqlite`).
- **Database**: SQLite stored at `./data/studycircle.db` locally or `/app/data/studycircle.db` inside a persistent Docker volume (`studycircle_data`).
- **WhatsApp Reminder Service (`/whatsapp-bot`)**: Standalone Node.js + TypeScript service using `@whiskeysockets/baileys` and `node-cron` (`Asia/Kolkata`), communicating with the web app over an authenticated internal API (`BOT_API_SECRET`).
- **PWA**: Installable Progressive Web App (`/manifest.webmanifest` + `/sw.js`).

---

## Initial Seeded Curriculum

Running the idempotent seed script populates:
- **7 Subjects** & **66 Lessons** (`Arise Recorded Lectures`):
  - `ANATOMY` (8 lessons)
  - `COMMUNITY MEDICINE PSM` (8 lessons)
  - `FORENSIC MEDICINE` (7 lessons)
  - `PATHOLOGY` (15 lessons)
  - `PHYSIOLOGY` (9 lessons)
  - `PSYCHIATRY` (4 lessons)
  - `RADIOLOGY` (15 lessons)
- **11 Automatic Achievements**
- **Default System & WhatsApp Settings** (`Asia/Kolkata`)
- **Initial Admin Account** (configured via `SEED_ADMIN_*` environment variables)

---

## Quick Start on Your Server (Proxmox / Docker Compose)

Deployment requires only **2 containers** (`web` + `whatsapp-bot`) — no external database server needed.

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and set strong random secrets:
- `NEXTAUTH_SECRET`: `openssl rand -base64 32`
- `BOT_API_SECRET`: `openssl rand -hex 32`
- `NEXTAUTH_URL` and `APP_BASE_URL`: e.g. `http://192.168.1.50:3000` (local LAN) or `https://study.yourdomain.com` (with Cloudflare Tunnel)
- `SEED_ADMIN_PASSWORD`: change from the default before first boot

### 2. Launch Services (Local LAN / Without Cloudflare Tunnel)

```bash
docker compose up -d --build
```

On startup, the `web` container automatically:
1. Applies SQLite migrations (`prisma migrate deploy`)
2. Runs the idempotent seed (`prisma/seed.ts`)
3. Serves StudyCircle on port `3000`

### 3. Optional: External HTTPS via Cloudflare Tunnel

1. Create a Tunnel in the Cloudflare Zero Trust dashboard pointing public hostname `https://study.yourdomain.com` to `http://web:3000`.
2. Set `CLOUDFLARE_TUNNEL_TOKEN`, `NEXTAUTH_URL=https://study.yourdomain.com`, and `APP_BASE_URL=https://study.yourdomain.com` in `.env`.
3. Start with the `cloudflare` profile:

```bash
docker compose --profile cloudflare up -d --build
```

---

## Running Locally (Without Docker)

```bash
node scripts/start-local.mjs
```

This initializes `./data/studycircle.db`, applies migrations, seeds the admin user (`admin` / `ChangeMeAdmin123!`) and 66 Arise lessons, starts the WhatsApp bot on port `3001`, and starts Next.js on `http://localhost:3000`.

---

## WhatsApp Bot Pairing & Important Disclaimers

1. Open **Admin Console → WhatsApp Bot** in the web UI.
2. Scan the QR code using WhatsApp on a dedicated secondary phone number (**Linked Devices → Link a Device**).
3. Select the target study group from the dropdown (or paste its `@g.us` Group JID) and save.
4. Scheduled IST (`Asia/Kolkata`) messages:
   - **8:00 PM IST**: Daily check-in reminder with direct link to `/daily-log`.
   - **9:00 PM IST**: Follow-up reminder **only** listing students who have not submitted that day (skipped if everyone has logged).
   - **10:30 PM IST**: Nightly completion summary (can be toggled off in Admin).

> **Important Notice on Unofficial WhatsApp Automation**:
> The bundled bot uses `@whiskeysockets/baileys` (reverse-engineered WhatsApp Web protocol). Unofficial WhatsApp automation is **not supported by Meta**, can break after WhatsApp protocol updates, and **may violate WhatsApp Terms of Service** (risking temporary or permanent bans on the linked phone number). Do not pair your primary personal WhatsApp number. For official reliability, replace the transport inside `whatsapp-bot/src/index.ts` with the **WhatsApp Business Cloud API**.

---

## Backup & Restore

```bash
chmod +x scripts/backup.sh scripts/restore.sh
./scripts/backup.sh ./backups
```

Restore from backup:

```bash
./scripts/restore.sh ./backups/studycircle_db_YYYYMMDD_HHMMSS.sqlite ./backups/studycircle_whatsapp_YYYYMMDD_HHMMSS.tar.gz
```

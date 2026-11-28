import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

const rootDir = process.cwd();
const envPath = path.join(rootDir, ".env");
const dataDir = path.join(rootDir, "data");
fs.mkdirSync(dataDir, { recursive: true });

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

if (!fs.existsSync(envPath)) {
  const nextAuthSecret = crypto.randomBytes(32).toString("base64");
  const botSecret = crypto.randomBytes(24).toString("hex");
  const defaultEnv = [
    'DATABASE_URL="file:./data/studycircle.db"',
    `NEXTAUTH_SECRET="${nextAuthSecret}"`,
    'NEXTAUTH_URL="http://localhost:3000"',
    'APP_BASE_URL="http://localhost:3000"',
    `BOT_API_SECRET="${botSecret}"`,
    'WHATSAPP_BOT_URL="http://localhost:3001"',
    'WHATSAPP_TIMEZONE="Asia/Kolkata"',
    'SEED_ADMIN_NAME="StudyCircle Admin"',
    'SEED_ADMIN_EMAIL="admin@studycircle.local"',
    'SEED_ADMIN_USERNAME="admin"',
    'SEED_ADMIN_PASSWORD="ChangeMeAdmin123!"',
    "",
  ].join("\n");
  fs.writeFileSync(envPath, defaultEnv, "utf8");
  console.log("[local] Created .env with SQLite configuration.");
}

const fileEnv = parseEnvFile(envPath);
const dbPath = path.join(dataDir, "studycircle.db");
const childEnv = {
  ...process.env,
  ...fileEnv,
  DATABASE_URL: `file:${dbPath}`,
  NEXTAUTH_URL: fileEnv.NEXTAUTH_URL || "http://localhost:3000",
  APP_BASE_URL: fileEnv.APP_BASE_URL || "http://localhost:3000",
  WHATSAPP_BOT_URL: fileEnv.WHATSAPP_BOT_URL || "http://localhost:3001",
};

function runCommandSync(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      env: childEnv,
      stdio: "inherit",
      shell: true,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

console.log("[local] Applying SQLite migrations...");
await runCommandSync("npx", ["prisma", "migrate", "deploy"]);

console.log("[local] Running idempotent seed...");
await runCommandSync("npx", ["tsx", "prisma/seed.ts"]);

console.log("[local] Starting WhatsApp bot service on port 3001...");
const botProc = spawn("node", ["whatsapp-bot/dist/index.js"], {
  cwd: rootDir,
  env: {
    ...childEnv,
    APP_INTERNAL_URL: "http://127.0.0.1:3000",
    BOT_PORT: "3001",
    WHATSAPP_AUTH_DIR: path.join(rootDir, "whatsapp-bot", "auth_info"),
  },
  stdio: "inherit",
});

console.log("[local] Starting StudyCircle web app on http://localhost:3000 ...");
const webProc = spawn("npx", ["next", "dev", "-p", "3000"], {
  cwd: rootDir,
  env: childEnv,
  stdio: "inherit",
  shell: true,
});

function shutdown() {
  botProc.kill();
  webProc.kill();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

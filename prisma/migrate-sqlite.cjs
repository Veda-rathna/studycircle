const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const dbUrl = process.env.DATABASE_URL || "file:/app/data/studycircle.db";
const dbPath = dbUrl.replace(/^file:/, "");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

function runSqlite(sql) {
  return execFileSync("sqlite3", [dbPath], {
    input: sql,
    encoding: "utf8",
  });
}

runSqlite(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checksum" TEXT NOT NULL,
    "finished_at" DATETIME,
    "migration_name" TEXT NOT NULL,
    "logs" TEXT,
    "rolled_back_at" DATETIME,
    "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
  );
`);

const appliedRaw = runSqlite(
  `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL;`
).trim();
const applied = new Set(
  appliedRaw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
);

const migrationsDir = path.resolve(__dirname, "migrations");
const entries = fs.existsSync(migrationsDir)
  ? fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
  : [];

for (const name of entries) {
  if (applied.has(name)) continue;
  const sqlFile = path.join(migrationsDir, name, "migration.sql");
  if (!fs.existsSync(sqlFile)) continue;

  const sql = fs.readFileSync(sqlFile, "utf8");
  const checksum = crypto.createHash("sha256").update(sql).digest("hex");
  const id = crypto.randomUUID();
  const safeName = name.replace(/'/g, "''");

  console.log(`[migrate] Applying ${name}...`);
  runSqlite(`
    BEGIN;
    ${sql}
    INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count")
    VALUES ('${id}', '${checksum}', CURRENT_TIMESTAMP, '${safeName}', 1);
    COMMIT;
  `);
}

console.log("[migrate] Database schema is up to date.");

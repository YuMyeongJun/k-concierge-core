/**
 * Applies the SQL migrations in prisma/migrations to the database at DATABASE_URL.
 *
 * Works for a local SQLite file and for a hosted libSQL / Turso database, which
 * `prisma migrate deploy` cannot reach. Safe to run on every deploy: applied
 * migrations are recorded and skipped. A database already migrated by
 * `prisma migrate dev` is recognised through Prisma's own ledger.
 *
 *   npm run db:deploy
 */
import "dotenv/config";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";

const MIGRATIONS_DIR = join(process.cwd(), "prisma", "migrations");

async function main() {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });

  await client.execute(
    "CREATE TABLE IF NOT EXISTS _kc_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  );
  const applied = new Set<string>();
  for (const row of (await client.execute("SELECT name FROM _kc_migrations")).rows) applied.add(String(row.name));

  const prismaLedger = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_prisma_migrations'",
  );
  if (prismaLedger.rows.length > 0) {
    const rows = (await client.execute("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL")).rows;
    for (const row of rows) applied.add(String(row.migration_name));
  }

  const names = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(MIGRATIONS_DIR, entry.name, "migration.sql")))
    .map((entry) => entry.name)
    .sort();

  let count = 0;
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, name, "migration.sql"), "utf8");
    // One migration is one transaction: it applies completely or not at all.
    await client.executeMultiple(`BEGIN;\n${sql}\nINSERT INTO _kc_migrations (name) VALUES ('${name.replace(/'/g, "''")}');\nCOMMIT;`);
    console.log(`applied ${name}`);
    count += 1;
  }
  console.log(count === 0 ? "Database is up to date." : `Applied ${count} migration(s).`);
  client.close();
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});

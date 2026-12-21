// First-run helper: creates .env from .env.example with freshly generated local secrets.
// Never overwrites an existing .env.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env already exists, left untouched.");
} else {
  const secret = (bytes) => randomBytes(bytes).toString("base64url");
  const password = secret(12);
  const env = readFileSync(".env.example", "utf8")
    .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD="${password}"`)
    .replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET="${secret(32)}"`)
    .replace(/^AGENT_WEBHOOK_SECRET=.*$/m, `AGENT_WEBHOOK_SECRET="${secret(32)}"`);
  writeFileSync(".env", env, { mode: 0o600 });
  console.log("Created .env with generated secrets.");
  console.log(`Admin password for /admin: ${password}`);
}

import "server-only";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * One Prisma client per server process. libSQL reads a local SQLite file
 * (`file:./dev.db`) in development and Docker, and a hosted Turso database
 * (`libsql://…` plus DATABASE_AUTH_TOKEN) on serverless platforms.
 */
function createClient(): PrismaClient {
  const adapter = new PrismaLibSql({
    url: process.env.DATABASE_URL ?? "file:./dev.db",
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { __kcPrisma?: PrismaClient };

export const db: PrismaClient = globalForPrisma.__kcPrisma ?? createClient();

// Next.js reloads modules in development; keep the connection across reloads.
if (process.env.NODE_ENV !== "production") globalForPrisma.__kcPrisma = db;

export type Db = PrismaClient;

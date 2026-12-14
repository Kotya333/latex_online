import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

function createPool(): Pool {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const isLocal =
    databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");

  return new Pool({
    connectionString: databaseUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

const globalForDb = globalThis as typeof globalThis & {
  __texspacePool?: Pool;
};

let poolInstance: Pool | undefined;

function getPool(): Pool {
  if (!poolInstance) {
    poolInstance = globalForDb.__texspacePool ?? createPool();
    if (process.env.NODE_ENV !== "production") {
      globalForDb.__texspacePool = poolInstance;
    }
  }
  return poolInstance;
}

export type Database = ReturnType<typeof drizzle>;

let dbInstance: Database | undefined;

/**
 * Lazily creates the pool/drizzle instance so that the module itself can be
 * imported during `next build` (e.g. for route analysis) without DATABASE_URL.
 */
export function getDb(): Database {
  if (!dbInstance) {
    dbInstance = drizzle(getPool());
  }
  return dbInstance;
}

export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb();
    const value = (instance as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

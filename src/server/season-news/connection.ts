import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getPostgresDb, type PostgresDatabase } from "@/server/postgres/connection";
import { postgresSchema } from "@/server/postgres/schema";

type NewsGlobal = typeof globalThis & { __tarkovNewsDb?: { url: string; db: PostgresDatabase } };

/**
 * The database the news repository uses: `NEWS_DATABASE_URL` when set, else the shared `DATABASE_URL`
 * pool. jacobv sets it to production only while working on news, so the rest of local dev keeps reading
 * the local database. A separate small pool is kept per URL for the override.
 */
export function getNewsDb(): PostgresDatabase {
	const url = process.env.NEWS_DATABASE_URL?.trim();
	if (!url || url === process.env.DATABASE_URL?.trim()) return getPostgresDb();
	const global = globalThis as NewsGlobal;
	if (global.__tarkovNewsDb?.url !== url) {
		const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 });
		pool.on("error", (error) => console.error("[season-news] Idle client error:", error.message));
		global.__tarkovNewsDb = { url, db: drizzle(pool, { schema: postgresSchema }) };
	}
	return global.__tarkovNewsDb.db;
}

/** Host only, for logs that must name the target without the credentials. */
export function newsDatabaseHost(): string {
	const url = process.env.NEWS_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim() || "";
	try {
		return new URL(url).host;
	} catch {
		return "unknown";
	}
}

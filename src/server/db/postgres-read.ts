import "server-only";

import { eq } from "drizzle-orm";
import type { TarkovDataMode } from "@/types/common";
import { catalogStatus } from "@/server/postgres/schema";
import { getPostgresDb, type PostgresDatabase } from "@/server/postgres/connection";
import { DatabaseConfigurationError, DatabaseTransientReadError } from "./errors";
import { TARKOV_JSON_GAME_MODES } from "@/lib/game-mode";
import { catalogVersionTag, tagDrivenRevalidateSeconds } from "./cache-tags";
import { boundedReadCache, evictMemoizedReads, memoizedRead } from "./read-cache";

// Version identities are invalidated per mode (`catalog-version:${mode}`) by the worker-called revalidate
// route and by any read that observes a newer version; the TTL only bounds a lost call.
const VERSION_MEMO_MS = 60_000;
// The pre-revalidation lifetime (2 h) applies when REVALIDATE_SECRET is unset.
const VERSION_FALLBACK_REVALIDATE_SECONDS = 2 * 60 * 60;

export function getDatabase(db?: PostgresDatabase): PostgresDatabase {
	return db ?? getPostgresDb();
}

async function readCatalogVersion(mode: TarkovDataMode, db: PostgresDatabase): Promise<string> {
	const row = await db
		.select({ contentVersion: catalogStatus.contentVersion })
		.from(catalogStatus)
		.where(eq(catalogStatus.mode, mode))
		.limit(1)
		.then((rows) => rows[0]);
	if (!row || !Number.isSafeInteger(row.contentVersion) || row.contentVersion <= 0) {
		throw new DatabaseConfigurationError(`No initialized PostgreSQL catalog exists for ${mode}. Run db:update.`);
	}
	return String(row.contentVersion);
}

/**
 * Modes whose tagged version entry is known to be stale but could not be invalidated
 * where the mismatch was observed. Version reads for them bypass the data cache until revalidation succeeds.
 */
function staleCatalogVersions(): Set<TarkovDataMode> {
	const g = globalThis as typeof globalThis & { __tarkovStaleCatalogVersions?: Set<TarkovDataMode> };
	return (g.__tarkovStaleCatalogVersions ??= new Set());
}

async function revalidateCatalogVersionTags(modes: readonly TarkovDataMode[]): Promise<boolean> {
	try {
		const { revalidateTag } = await import("next/cache");
		for (const mode of modes) revalidateTag(catalogVersionTag(mode), { expire: 0 });
		return true;
	} catch {
		// Next rejects revalidation during render, inside cached functions (closing checks run inside the
		// cached builds that call them), and outside a request scope.
		return false;
	}
}

/**
 * The current catalog version. Without an explicit database this is served from a per-instance memo
 * backed by the tagged data cache, so steady-state requests do not query PostgreSQL for it.
 */
export async function getCatalogVersion(mode: TarkovDataMode, db?: PostgresDatabase): Promise<string> {
	if (db) return readCatalogVersion(mode, db);
	return memoizedRead(`catalog-version:${mode}`, VERSION_MEMO_MS, async () => {
		// The worker targets the deployed site, not each developer's persistent Next cache.
		if (process.env.NODE_ENV === "development") return readCatalogVersion(mode, getPostgresDb());
		const stale = staleCatalogVersions();
		if (stale.has(mode)) {
			if (await revalidateCatalogVersionTags([mode])) stale.delete(mode);
			return readCatalogVersion(mode, getPostgresDb());
		}
		return boundedReadCache(
			["catalog-version", mode],
			() => readCatalogVersion(mode, getPostgresDb()),
			tagDrivenRevalidateSeconds(VERSION_FALLBACK_REVALIDATE_SECONDS),
			{
				tags: [catalogVersionTag(mode)],
			},
		);
	});
}

/**
 * Retry the complete operation, outside version-keyed caches. Some queries turn rejected
 * domains into partial payloads, so check the memo again even when the callback resolves.
 * A closing mismatch evicts that memo; normal reads share the original promise.
 */
export async function withCatalogVersion<T>(mode: TarkovDataMode, read: (version: string) => Promise<T>): Promise<T> {
	const version = await getCatalogVersion(mode);
	let result: T;
	try {
		result = await read(version);
	} catch (error) {
		if (!(error instanceof DatabaseTransientReadError)) throw error;
		const current = await getCatalogVersion(mode);
		if (current === version) throw error;
		return read(current);
	}
	const current = await getCatalogVersion(mode);
	return current === version ? result : read(current);
}

/** Drop cached version identities so the next read observes the committed catalog. */
export async function invalidateCatalogVersion(mode?: TarkovDataMode): Promise<void> {
	const modes = mode ? [mode] : TARKOV_JSON_GAME_MODES;
	if (!(await revalidateCatalogVersionTags(modes))) for (const stale of modes) staleCatalogVersions().add(stale);
	// Keep the old memo until the tag is invalidated or marked stale. Otherwise a concurrent
	// request can refill it from the old tagged entry while revalidation is pending.
	evictMemoizedReads((key) => (mode ? key === `catalog-version:${mode}` : key.startsWith("catalog-version:")));
}

/** Assert that a composed read still belongs to the catalog version selected by its caller. */
export async function assertCatalogVersion(
	mode: TarkovDataMode,
	expectedVersion: string,
	db?: PostgresDatabase,
): Promise<void> {
	if ((await readCatalogVersion(mode, getDatabase(db))) !== expectedVersion) {
		await invalidateCatalogVersion(mode);
		throw new DatabaseTransientReadError("The current data changed while loading. Retry the request.");
	}
}

/**
 * Catalog updates bump content_version in the same transaction as their row writes, and versions only
 * increase. A read that finishes while the version still equals the one it started from is therefore
 * consistent, so a caller-supplied version needs only the closing check.
 */
export async function withStableCatalogRead<T>(
	mode: TarkovDataMode,
	read: (db: PostgresDatabase, contentVersion: string) => Promise<T>,
	database?: PostgresDatabase,
	expectedVersion?: string,
): Promise<{ data: T; contentVersion: string }> {
	const db = getDatabase(database);
	const before = expectedVersion ?? (await readCatalogVersion(mode, db));
	const data = await read(db, before);
	await assertCatalogVersion(mode, before, db);
	return { data, contentVersion: before };
}

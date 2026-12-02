import { gunzipSync, gzipSync } from "node:zlib";

// Leave ample room below Next's 2 MB entry limit, including cache metadata.
export const MAX_CACHE_BYTES = 512 * 1024;
/** Base64 gzip entries (whole-domain catalog reads); still well below the 2 MB limit. */
export const MAX_COMPRESSED_CACHE_BYTES = 1536 * 1024;
export const ENTITY_BATCH_SIZE = 128;

export function canonicalIds(ids: readonly string[]): string[] {
	return [...new Set(ids)].sort();
}

export async function mapBatches<T>(ids: readonly string[], read: (batch: string[]) => Promise<T>): Promise<T[]> {
	const batches = Array.from({ length: Math.max(1, Math.ceil(ids.length / ENTITY_BATCH_SIZE)) }, (_, index) =>
		ids.slice(index * ENTITY_BATCH_SIZE, (index + 1) * ENTITY_BATCH_SIZE),
	);
	const results: T[] = [];
	// Three independent batches at a time; Promise.all preserves input order.
	for (let index = 0; index < batches.length; index += 3) {
		results.push(...(await Promise.all(batches.slice(index, index + 3).map(read))));
	}
	return results;
}

/** Share of the entry limit above which a fill is reported, so growth is seen before it hits the limit. */
export const CACHE_SIZE_WARN_RATIO = 0.85;
const OVERSIZE_LOG_INTERVAL_MS = 5 * 60_000;

/**
 * An entry too large for Next's data cache is not stored as a value. A rejected callback would leave the
 * previous entry in place (a stale refill keeps serving the old value, so prices would freeze), so the
 * callback returns this small marker instead: it replaces the stale entry, and readers that see it read
 * the source directly and log `cache-entry-oversized`.
 */
interface OversizedMarker {
	__oversized: number;
}

function isOversizedMarker(value: unknown): value is OversizedMarker {
	return typeof value === "object" && value !== null && typeof (value as OversizedMarker).__oversized === "number";
}

export interface CacheSizeReport {
	key: string;
	bytes: number;
	limit: number;
	oversized: boolean;
	at: number;
}

const reportGlobal = globalThis as typeof globalThis & {
	__tarkovCacheSizeReports?: Map<string, CacheSizeReport>;
	__tarkovOversizeLoggedAt?: Map<string, number>;
};

function recordCacheSize(key: string[], bytes: number, limit: number, oversized: boolean): void {
	const name = key.join(":");
	(reportGlobal.__tarkovCacheSizeReports ??= new Map()).set(name, {
		key: name,
		bytes,
		limit,
		oversized,
		at: Date.now(),
	});
	if (oversized) console.warn(`[cache] ${JSON.stringify({ event: "cache-entry-oversized", key: name, bytes, limit })}`);
	else if (bytes > limit * CACHE_SIZE_WARN_RATIO)
		console.warn(
			`[cache] ${JSON.stringify({ event: "cache-entry-near-limit", key: name, bytes, limit, percent: Math.round((bytes / limit) * 100) })}`,
		);
}

/** Size reports recorded since `since` (epoch ms) for keys with `keyPart` as one of their parts. */
export function cacheSizeReportsSince(since: number, keyPart: string): CacheSizeReport[] {
	return [...(reportGlobal.__tarkovCacheSizeReports?.values() ?? [])].filter(
		(report) => report.at >= since && report.key.split(":").includes(keyPart),
	);
}

/** Repeats the oversize warning for readers that bypass the cache, at most once per interval per key. */
function logOversizedRead(key: string[], bytes: number): void {
	const name = key.join(":");
	const logged = (reportGlobal.__tarkovOversizeLoggedAt ??= new Map());
	const now = Date.now();
	if (now - (logged.get(name) ?? 0) < OVERSIZE_LOG_INTERVAL_MS) return;
	logged.set(name, now);
	console.warn(`[cache] ${JSON.stringify({ event: "cache-entry-oversized", key: name, bytes, reading: "source" })}`);
}

let dataCacheOverride: typeof import("next/cache").unstable_cache | undefined;

/** Test seam: serve every `boundedReadCache` call from this cache (pass nothing to restore Next's). */
export function overrideDataCacheForTests(cache?: typeof import("next/cache").unstable_cache): void {
	dataCacheOverride = cache;
}

export interface ReadCacheOptions {
	/** Store gzip-compressed JSON so whole-domain catalog reads fit under the entry limit. */
	compress?: boolean;
	tags?: string[];
	cache?: typeof import("next/cache").unstable_cache;
}

export async function boundedReadCache<T>(
	key: string[],
	read: () => Promise<T>,
	revalidate: number | false = false,
	cacheOrOptions?: typeof import("next/cache").unstable_cache | ReadCacheOptions,
): Promise<T> {
	const options = typeof cacheOrOptions === "function" ? { cache: cacheOrOptions } : (cacheOrOptions ?? {});
	const unstable_cache = options.cache ?? dataCacheOverride ?? (await import("next/cache")).unstable_cache;
	// The value this call's own callback produced (a miss or a blocking refill), delivered without a second read.
	let fresh: { value: T } | undefined;
	const stored = await unstable_cache(
		async () => {
			const value = await read();
			fresh = { value };
			const json = JSON.stringify(value);
			const entry = options.compress ? { gz: gzipSync(json).toString("base64") } : value;
			const size = options.compress ? (entry as { gz: string }).gz.length : Buffer.byteLength(json, "utf8");
			const limit = options.compress ? MAX_COMPRESSED_CACHE_BYTES : MAX_CACHE_BYTES;
			recordCacheSize(key, size, limit, size > limit);
			if (size > limit) return { __oversized: size } satisfies OversizedMarker;
			return entry;
		},
		["postgres-read-v1", ...(options.compress ? ["gz"] : []), ...key],
		{ revalidate, ...(options.tags ? { tags: options.tags } : {}) },
	)();
	if (isOversizedMarker(stored)) {
		if (fresh) return fresh.value;
		logOversizedRead(key, stored.__oversized);
		return read();
	}
	return options.compress
		? (JSON.parse(gunzipSync(Buffer.from((stored as { gz: string }).gz, "base64")).toString("utf8")) as T)
		: (stored as T);
}

type MemoEntry = { value: Promise<unknown>; expiresAt: number };
const memoGlobal = globalThis as typeof globalThis & { __tarkovReadMemo?: Map<string, MemoEntry> };

/** Per-instance memo in front of the shared data cache. Rejections are never kept. */
export function memoizedRead<T>(key: string, ttlMs: number, read: () => Promise<T>): Promise<T> {
	const memo = (memoGlobal.__tarkovReadMemo ??= new Map());
	const now = Date.now();
	const hit = memo.get(key);
	if (hit && hit.expiresAt > now) return hit.value as Promise<T>;
	const value = read().catch((error) => {
		if (memo.get(key)?.value === value) memo.delete(key);
		throw error;
	});
	memo.set(key, { value, expiresAt: now + ttlMs });
	return value;
}

export function evictMemoizedReads(predicate: (key: string) => boolean): void {
	const memo = memoGlobal.__tarkovReadMemo;
	if (!memo) return;
	for (const key of [...memo.keys()]) if (predicate(key)) memo.delete(key);
}

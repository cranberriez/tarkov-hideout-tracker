import { localPreview } from "../../lib/catalog/preview";
import type { TarkovDataMode } from "@/types/common";
import { priceRowsMemoKey, readModelMemoPrefix } from "./cache-tags";
import { getCachedTraderOffers } from "./catalog-cache";
import { getHigherLowerPageData } from "./higher-lower";
import { getMarketPageData } from "./market-page";
import { getCatalogVersion } from "./postgres-read";
import { getCurrentPriceData } from "./price-data";
import { CACHE_SIZE_WARN_RATIO, cacheSizeReportsSince, evictMemoizedReads, type CacheSizeReport } from "./read-cache";
import { getDataStatusView } from "./shared-api-data";
import { getTraderAlibiPageData } from "./trader-alibi";

/**
 * Refills one mode's whole-mode cache entries right after the worker's revalidate call, so the first
 * visitor does not have to. `revalidateTag(tag, "max")` leaves the stale entry in place and a read of
 * it returns the stale value at once while the refill runs in the background: in a route handler Next
 * registers that refill on the request's work store (`pendingRevalidates`) and keeps the invocation
 * alive for it, but nothing tells the caller when it is done. This awaits it, so a 200 means the refills
 * finished (an entry over the cache limit is reported in `oversized`, not stored).
 */
export const WARM_TIMEOUT_MS = 45_000;

export interface WarmResult {
	mode: TarkovDataMode;
	reads: number;
	failed: string[];
	refills: number;
	/** False when the Next work store could not be reached, so the refills were not awaited. */
	waited: boolean;
	timedOut: boolean;
	/** Entries refilled during this warm that did not fit the data cache (readers go to Postgres for them). */
	oversized: Pick<CacheSizeReport, "key" | "bytes" | "limit">[];
	/** Entries stored but close to the limit. */
	nearLimit: Pick<CacheSizeReport, "key" | "bytes" | "limit">[];
}

/**
 * This instance's memos for a mode. The revalidate call may have landed on another instance, leaving a warm
 * memo here that would make every read below a hit and the whole warm a no-op, so they go before the reads
 * (the version read is memoized too, and a hit there hides a flipped catalog version) and again after.
 */
function evictModeMemos(mode: TarkovDataMode): void {
	evictMemoizedReads(
		(key) =>
			key.startsWith(readModelMemoPrefix(mode)) ||
			key === priceRowsMemoKey(mode) ||
			key === `offers:${mode}` ||
			key === `catalog-version:${mode}`,
	);
}

type WarmRead = [name: string, read: () => Promise<unknown>];

function defaultReads(mode: TarkovDataMode): WarmRead[] {
	if (localPreview) return [];
	return [
		// Hard-expired by a catalog revalidate (never served stale), so this one refills before it returns.
		["catalog-version", () => getCatalogVersion(mode)],
		["prices", () => getCurrentPriceData(mode, [])],
		["offers", () => getCachedTraderOffers(mode)],
		["market", () => getMarketPageData(mode)],
		["higher-lower", () => getHigherLowerPageData(mode)],
		["trader-alibi", () => getTraderAlibiPageData(mode)],
		["status", () => getDataStatusView(mode)],
	];
}

/**
 * The refills the reads just scheduled on this request's work store. This is the one dependency on a Next
 * internal (`next/dist`, so a Next upgrade can move it): the import and both lookups are guarded and
 * a miss is logged loudly rather than silently turning the warm into a fire-and-forget. The warm still
 * works then (Next hands the refills to `waitUntil`), it just cannot say when they finished.
 * `warm-caches.test.ts` fails when the export disappears.
 */
async function pendingRefills(): Promise<{ promises: Promise<unknown>[]; waited: boolean }> {
	try {
		const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external");
		if (typeof workAsyncStorage?.getStore !== "function") {
			console.error(
				"[warm] work-store-api-missing: workAsyncStorage.getStore is not a function; refills are not awaited",
			);
			return { promises: [], waited: false };
		}
		const store = workAsyncStorage.getStore();
		if (!store) {
			console.error("[warm] work-store-missing: no work store for this request; refills are not awaited");
			return { promises: [], waited: false };
		}
		// Absent when no read was stale or missed, which is normal for a warm that finds nothing to do.
		if (!store.pendingRevalidates)
			console.warn("[warm] pendingRevalidates is absent: nothing was refilled (or Next renamed it)");
		return { promises: Object.values(store.pendingRevalidates ?? {}), waited: true };
	} catch (error) {
		console.error("[warm] work-store-import-failed: refills are not awaited", error);
		return { promises: [], waited: false };
	}
}

export async function warmModeCaches(
	mode: TarkovDataMode,
	reads: WarmRead[] = defaultReads(mode),
): Promise<WarmResult> {
	const failed: string[] = [];
	const startedAt = Date.now();
	evictModeMemos(mode);
	await Promise.all(
		reads.map(async ([name, read]) => {
			try {
				await read();
			} catch {
				failed.push(name);
			}
		}),
	);

	// Stale reads above scheduled their refills on this request's store; wait for them to be stored.
	const { promises: pending, waited } = await pendingRefills();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<"timeout">((resolve) => {
		timer = setTimeout(() => resolve("timeout"), WARM_TIMEOUT_MS);
	});
	const outcome = await Promise.race([Promise.allSettled(pending), timeout]);
	clearTimeout(timer);

	// The reads above memoized whatever they saw first, which for a refill was the stale value. Drop those
	// copies so the next visitor reads the refilled entries instead of up to a minute of the old ones.
	evictModeMemos(mode);
	const sizes = cacheSizeReportsSince(startedAt, mode).map(({ key, bytes, limit, oversized }) => ({
		key,
		bytes,
		limit,
		oversized,
	}));
	const slim = ({ key, bytes, limit }: (typeof sizes)[number]) => ({ key, bytes, limit });
	return {
		mode,
		reads: reads.length,
		failed,
		refills: pending.length,
		waited,
		timedOut: outcome === "timeout",
		oversized: sizes.filter((report) => report.oversized).map(slim),
		nearLimit: sizes
			.filter((report) => !report.oversized && report.bytes > report.limit * CACHE_SIZE_WARN_RATIO)
			.map(slim),
	};
}

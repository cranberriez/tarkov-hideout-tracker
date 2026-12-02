import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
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

export async function warmModeCaches(mode: TarkovDataMode): Promise<WarmResult> {
	const reads: [name: string, read: () => Promise<unknown>][] = [
		// Hard-expired by a catalog revalidate (never served stale), so this one refills before it returns.
		["catalog-version", () => getCatalogVersion(mode)],
		["prices", () => getCurrentPriceData(mode, [])],
		["offers", () => getCachedTraderOffers(mode)],
		["market", () => getMarketPageData(mode)],
		["higher-lower", () => getHigherLowerPageData(mode)],
		["trader-alibi", () => getTraderAlibiPageData(mode)],
		["status", () => getDataStatusView(mode)],
	];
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
	const pending = Object.values(workAsyncStorage.getStore()?.pendingRevalidates ?? {});
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<"timeout">((resolve) => {
		timer = setTimeout(() => resolve("timeout"), WARM_TIMEOUT_MS);
	});
	const outcome = await Promise.race([Promise.allSettled(pending), timeout]);
	clearTimeout(timer);

	// The reads above memoized whatever they saw first, which for a refill was the stale value. Drop those
	// copies so the next visitor reads the refilled entries instead of up to a minute of the old ones.
	evictModeMemos(mode);
	const sizes = cacheSizeReportsSince(startedAt, mode).map(({ key, bytes, limit, oversized }) => ({ key, bytes, limit, oversized }));
	const slim = ({ key, bytes, limit }: (typeof sizes)[number]) => ({ key, bytes, limit });
	return {
		mode,
		reads: reads.length,
		failed,
		refills: pending.length,
		timedOut: outcome === "timeout",
		oversized: sizes.filter((report) => report.oversized).map(slim),
		nearLimit: sizes.filter((report) => !report.oversized && report.bytes > report.limit * CACHE_SIZE_WARN_RATIO).map(slim),
	};
}

import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import type { TarkovDataMode } from "@/types/common";
import { priceRowsMemoKey, readModelMemoPrefix } from "./cache-tags";
import { getCachedTraderOffers } from "./catalog-cache";
import { getHigherLowerPageData } from "./higher-lower";
import { getMarketPageData } from "./market-page";
import { getCatalogVersion } from "./postgres-read";
import { getCurrentPriceData } from "./price-data";
import { evictMemoizedReads } from "./read-cache";
import { getDataStatusView } from "./shared-api-data";
import { getTraderAlibiPageData } from "./trader-alibi";

/**
 * Refills one mode's whole-mode cache entries right after the worker's revalidate call, so the first
 * visitor does not have to. `revalidateTag(tag, "max")` leaves the stale entry in place and a read of
 * it returns the stale value at once while the refill runs in the background: in a route handler Next
 * registers that refill on the request's work store (`pendingRevalidates`) and keeps the invocation
 * alive for it, but nothing tells the caller when it is done. This awaits it, so a 200 means the new
 * entries are stored.
 */
export const WARM_TIMEOUT_MS = 45_000;

export interface WarmResult {
	mode: TarkovDataMode;
	reads: number;
	failed: string[];
	refills: number;
	timedOut: boolean;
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
	evictMemoizedReads((key) => key.startsWith(readModelMemoPrefix(mode)) || key === priceRowsMemoKey(mode) || key === `offers:${mode}`);
	return { mode, reads: reads.length, failed, refills: pending.length, timedOut: outcome === "timeout" };
}

import { cacheTag, readModelMemoKey, tagDrivenRevalidateSeconds, type CacheDomain } from "./cache-tags";
import { boundedReadCache, memoizedRead } from "./read-cache";
import type { TarkovDataMode } from "@/types/common";

/** Bounds how long an instance that missed the worker's revalidate call keeps a parsed entry. */
const READ_MODEL_MEMO_MS = 60_000;

/**
 * One data-cache entry per (name, mode) for a whole-mode read that takes no request input beyond the
 * mode (market, games, status). `domains` are the data the read depends on: the worker's revalidate call
 * for any of them drops the entry. The read must not stash time-dependent values: derive those per
 * request from what it returns. A read that throws is never stored, so return degraded results
 * (missing schema, partial failures) by catching outside this call, not inside `read`.
 */
export function cachedModeRead<T>(
	name: string,
	mode: TarkovDataMode,
	domains: readonly CacheDomain[],
	read: () => Promise<T>,
	options: { compress?: boolean } = {},
): Promise<T> {
	return memoizedRead(readModelMemoKey(name, mode), READ_MODEL_MEMO_MS, () =>
		boundedReadCache(["read-model", "1", name, mode], read, tagDrivenRevalidateSeconds(), {
			compress: options.compress,
			tags: domains.map((domain) => cacheTag(domain, mode)),
		}),
	);
}

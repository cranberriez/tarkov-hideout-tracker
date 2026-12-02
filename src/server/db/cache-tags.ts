import type { TarkovDataMode } from "@/types/common";

/**
 * Data Cache tags. Every tag carries the mode, so a push for one mode never touches another mode's
 * entries, and there is deliberately no wildcard tag. The worker-called revalidate route is the only
 * invalidator besides the catalog version check.
 */
export const CACHE_DOMAINS = ["prices", "offers", "catalog", "analytics"] as const;
export type CacheDomain = (typeof CACHE_DOMAINS)[number];

/** Safety net for tag-driven entries: the lifetime when a revalidate call is lost. */
export const TAG_DRIVEN_REVALIDATE_SECONDS = 24 * 60 * 60;

export function cacheTag(domain: CacheDomain, mode: TarkovDataMode): string {
	return `${domain}:${mode}`;
}

/** Version identity entries are invalidated immediately (never served stale) when the catalog flips. */
export function catalogVersionTag(mode: TarkovDataMode): string {
	return `catalog-version:${mode}`;
}

export function isCacheDomain(value: unknown): value is CacheDomain {
	return CACHE_DOMAINS.includes(value as CacheDomain);
}

/** Per-instance memo key for a mode's parsed whole-mode price rows (evicted by the revalidate route). */
export function priceRowsMemoKey(mode: TarkovDataMode): string {
	return `price-rows:${mode}`;
}

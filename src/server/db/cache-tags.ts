import type { TarkovDataMode } from "@/types/common";

/**
 * Data Cache tags. Every tag carries the mode, so a push for one mode never touches another mode's
 * entries, and there is deliberately no wildcard tag. The worker-called revalidate route is the only
 * invalidator besides the catalog version check.
 */
export const CACHE_DOMAINS = ["prices", "offers", "catalog", "analytics", "status"] as const;
export type CacheDomain = (typeof CACHE_DOMAINS)[number];

const TAG_DRIVEN_REVALIDATE_SECONDS = 24 * 60 * 60;

/** The lifetime tag-driven entries had before the worker could revalidate them. */
export const SHORT_REVALIDATE_SECONDS = 300;

/**
 * Lifetime for entries the worker refreshes through `/api/internal/revalidate`. A long lifetime is only
 * safe when that route can run, i.e. when `REVALIDATE_SECRET` is set on the site; otherwise nothing
 * invalidates the entry and it keeps its pre-revalidation lifetime (`fallbackSeconds`, default 300 s).
 * Read at call time from the runtime env (never inlined at build time) and pass the result straight to
 * `unstable_cache`'s per-call `revalidate` option; do not hoist it into a module constant.
 */
export function tagDrivenRevalidateSeconds(
	fallbackSeconds: number = SHORT_REVALIDATE_SECONDS,
	env: Record<string, string | undefined> = process.env,
): number {
	return env.REVALIDATE_SECRET?.trim() ? TAG_DRIVEN_REVALIDATE_SECONDS : fallbackSeconds;
}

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

/** Per-instance memo key for a mode's parsed read-model entry (see mode-read-cache.ts). */
export function readModelMemoKey(name: string, mode: TarkovDataMode): string {
	return `${readModelMemoPrefix(mode)}${name}`;
}

export function readModelMemoPrefix(mode: TarkovDataMode): string {
	return `read-model:${mode}:`;
}

/** Per-instance memo key for a mode's parsed whole-mode price rows (evicted by the revalidate route). */
export function priceRowsMemoKey(mode: TarkovDataMode): string {
	return `price-rows:${mode}`;
}

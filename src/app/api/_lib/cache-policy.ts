/**
 * The one place that decides how any response is cached.
 *
 * Every route (and the shared helpers behind it) asks for its headers by its own route ID and the
 * outcome it is returning: `cacheHeaders("items/relations", "complete")`. No route holds a header
 * string or picks a preset; to change how a route is cached, edit its entry in ROUTE_CACHE_POLICY.
 * The architecture test (cache-policy.test.ts) fails on a raw Cache-Control string anywhere else in
 * src, a route that does not use the registry, and an entry nothing uses.
 *
 * The cache model the entries are written against:
 * - Server Data Cache: catalog reads are keyed by catalog content version (no expiry); price, offer,
 *   analytics and status reads are tagged per mode and refilled when the market worker revalidates them.
 * - CDN: honours these headers. `revalidateTag` does NOT purge CDN-cached route responses, so a route's
 *   `s-maxage` (plus any `stale-while-revalidate`) is the upper bound on how stale it can be after a
 *   worker update. Choose it against the freshest volatile domain the payload embeds.
 * - Errors and partial payloads stay out of shared caches so a retry can succeed.
 *
 * Keep this file free of `@/` imports: the test loads it directly.
 */

/** The header vocabulary. Only this file may spell these out. */
const PRESETS = {
	/** Never stored, including by the browser. Private and player data, errors, anything retryable. */
	privateNoStore: "private, no-store",
	/** Not stored by any cache (partial payloads, invalid input, upstream errors). */
	noStore: "no-store",
	/** Browser 5 minutes, CDN 1 hour. */
	publicCdnHour: "public, max-age=300, s-maxage=3600",
	/** As publicCdnHour, and the CDN may serve one hour-old copy while it refreshes in the background. */
	publicCdnHourRevalidate: "public, max-age=300, s-maxage=3600, stale-while-revalidate=3600",
	/** Browser and CDN 5 minutes (priced payloads that follow the price push). */
	publicCdnFiveMinutes: "public, max-age=300, s-maxage=300",
	/** Browser 30 seconds, CDN 1 minute (identity and freshness probes). */
	shortLived: "public, max-age=30, s-maxage=60",
	/** Release-addressed content that can never change. */
	immutable: "public, max-age=31536000, immutable",
	/** Browser 5 minutes, CDN 2 hours with 5 minutes of background revalidation (provider histories and misses). */
	priceHistory: "public, max-age=300, s-maxage=7200, stale-while-revalidate=300",
	/** Browser 1 hour, CDN 1 day (IDs the current catalog cannot serve). */
	catalogMiss: "public, max-age=3600, s-maxage=86400",
	/** Browser 1 hour, CDN 6 hours, day-long background revalidation (Maps explorer provider documents). */
	mapExplorerData: "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
	/** Browser only, 1 hour (a URL-rewrite response that must never reach a shared cache). */
	privateBrowserHour: "private, max-age=3600",
} as const;

type Preset = keyof typeof PRESETS;

/**
 * What a response is. Each entry sets the outcomes it can return; an outcome an entry does not list is
 * uncacheable (`unauthorized` is private no-store).
 * - complete: a whole, valid answer.
 * - partial: a usable payload with domain errors or unresolved IDs; retryable, so uncached.
 * - empty: a valid answer that there is nothing to return (a provider or analyzer miss).
 * - notFound: an ID this deployment cannot serve.
 * - invalid: malformed input.
 * - conflict: the request raced a catalog or search revision change.
 * - unauthorized: missing or wrong credentials, disabled feature or rate limited.
 * - bulk: a valid answer whose request shape is an unbounded key space.
 * - error: a failed read or upstream.
 */
export type CacheOutcome =
	| "complete"
	| "partial"
	| "empty"
	| "notFound"
	| "invalid"
	| "conflict"
	| "unauthorized"
	| "bulk"
	| "error";

/** The data a route's payload depends on; `provider` is a live upstream call, `player` is per-user. */
type Domain = "catalog" | "offers" | "prices" | "analytics" | "status" | "provider" | "player" | "none";

type RoutePolicy = {
	/** One line tying the policy to the domains behind it. */
	reason: string;
	domains: readonly Domain[];
	/** Also pin the CDN-specific headers to the same value (the CDN then ignores Cache-Control). */
	pinCdn?: boolean;
	/**
	 * Required when a complete answer is not publicly cacheable: why it must stay out of shared caches.
	 * The architecture test fails on an entry that leaves its complete answer uncached without one.
	 */
	uncachedBecause?: string;
} & Partial<Record<CacheOutcome, Preset>>;

function policy(entry: RoutePolicy): RoutePolicy {
	return entry;
}

export const ROUTE_CACHE_POLICY = {
	"dev/catalog": policy({
		reason: "Local catalog snapshots are development-only.",
		domains: ["catalog", "prices", "offers", "analytics"],
		complete: "privateNoStore",
		uncachedBecause: "Local files can change on every generation.",
	}),
	// --- Page data (catalog-keyed payloads that embed independently refreshed trader offers) ---
	"page-data/hideout": policy({
		reason: "Catalog payload with trader offers; the CDN hour bounds how long a worker update goes unseen.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/station": policy({
		reason: "Station levels and requirements: catalog-keyed with embedded offers, so the CDN hour bounds staleness.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/station:recipes": policy({
		reason:
			"Station crafts and acquisition graph: catalog inputs are version-keyed, trader offers are the only volatile input, prices are excluded.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/items": policy({
		reason: "Item checklist: catalog-keyed with embedded offers; prices load separately.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/kappa": policy({
		reason: "Kappa checklist: catalog-keyed with embedded offers; prices load separately.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/quests/items": policy({
		reason: "Quest item presentations without prices or offers.",
		domains: ["catalog"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/quests": policy({
		reason: "Quest index: catalog-keyed, no prices or offers.",
		domains: ["catalog"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/uploader": policy({
		reason: "Station requirements and compact quests: catalog-keyed, no prices or offers. Errors never reach the CDN.",
		domains: ["catalog"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/profit:unpriced": policy({
		reason:
			"Full craft and barter graph without prices: catalog-keyed with embedded offers, the same inputs as the station recipes view.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),
	"page-data/profit:priced": policy({
		reason: "Full graph with current prices: held to five minutes to follow the price push.",
		domains: ["catalog", "offers", "prices"],
		complete: "publicCdnFiveMinutes",
	}),
	"page-data/market": policy({
		reason: "Market page: analyzer and price reads pushed hourly; the CDN hour matches that cadence.",
		domains: ["catalog", "analytics", "prices"],
		complete: "publicCdnHour",
	}),
	"page-data/games/higher-lower": policy({
		reason: "Analyzer values pushed hourly; the CDN hour matches that cadence.",
		domains: ["catalog", "analytics", "offers"],
		complete: "publicCdnHour",
	}),
	"page-data/games/trader-alibi": policy({
		reason: "Catalog and trader offers only; the CDN hour bounds how long a worker update goes unseen.",
		domains: ["catalog", "offers"],
		complete: "publicCdnHourRevalidate",
	}),

	// --- Item routes ---
	"items/prices": policy({
		reason: "Current prices for requested IDs; the CDN hour is the bound after a price push. Failures are never shared.",
		domains: ["prices"],
		complete: "publicCdnHour",
	}),
	"items/relations": policy({
		reason: "Precomputed item view (catalog-keyed); priced requests embed one market price, bounded by the CDN hour.",
		domains: ["catalog", "prices"],
		complete: "publicCdnHour",
	}),
	"items/usage": policy({
		reason: "Precomputed item view (catalog-keyed) with trader offers; priced requests embed market prices.",
		domains: ["catalog", "offers", "prices"],
		complete: "publicCdnHour",
	}),
	"items/acquisition-tree": policy({
		reason: "Precomputed item view (catalog-keyed) with trader offers; priced requests embed market prices.",
		domains: ["catalog", "offers", "prices"],
		complete: "publicCdnHour",
	}),
	"items/price-history": policy({
		reason: "Provider history (live upstream, cached 7200 s server-side); unknown IDs are a catalog miss and can sit a day.",
		domains: ["provider", "catalog"],
		complete: "priceHistory",
		empty: "priceHistory",
		notFound: "catalogMiss",
	}),
	"items/market-analytics": policy({
		reason: "Analyzer writes a few rows per item per day, so an hour of CDN reuse is safe for hits and not-analyzed misses.",
		domains: ["analytics"],
		complete: "publicCdnHour",
		empty: "publicCdnHour",
	}),
	"items/search": policy({
		reason: "Free-text query: an unbounded key space and cheap per call, so no shared cache.",
		domains: ["catalog"],
		complete: "privateNoStore",
		uncachedBecause: "free-text queries are an unbounded key space; each call is a cheap indexed read",
	}),

	// --- Quests, search, status, conversion ---
	"quests/details": policy({
		reason: "Catalog-keyed quest details; only the single-ID shape is cached, multi-ID lists are an unbounded key space.",
		domains: ["catalog"],
		complete: "publicCdnHour",
	}),
	search: policy({
		reason: "Current search manifest, validated by ETag; short because the catalog version can flip under it.",
		domains: ["catalog"],
		complete: "shortLived",
	}),
	"search:identity": policy({
		reason: "Catalog identity probe clients poll to learn whether their manifest is current; must stay fresh.",
		domains: ["catalog"],
		complete: "shortLived",
	}),
	"search:release": policy({
		reason: "Manifest addressed by its own release ID: content for a release never changes.",
		domains: ["catalog"],
		complete: "immutable",
	}),
	"data/status": policy({
		reason: "Release and price freshness timestamps; a footer probe that is allowed to lag by a minute.",
		domains: ["status", "catalog", "prices"],
		complete: "shortLived",
	}),
	"conversion/legacy-profile": policy({
		reason: "Public catalog station list for converting an old profile in the browser; no player data in the request or reply.",
		domains: ["catalog"],
		complete: "publicCdnHour",
	}),
	"conversion/completed-items": policy({
		reason: "Public catalog station and item identities for conversion in the browser; no player data in the request or reply.",
		domains: ["catalog"],
		complete: "publicCdnHour",
	}),

	// --- Maps and previews ---
	"maps/explorer": policy({
		reason: "Provider map document, not stored locally; six hours at the CDN with a day of background revalidation.",
		domains: ["provider"],
		complete: "mapExplorerData",
	}),
	"og/season-preview": policy({
		reason: "A URL's image never changes (design version is in the URL); pinned on every CDN header, and the redirect to the canonical URL is immutable too.",
		domains: ["none"],
		pinCdn: true,
		complete: "immutable",
	}),
	"og-share": policy({
		reason: "Link-preview HTML behind a User-Agent rewrite of a public URL: browser only, a shared entry would reach people.",
		domains: ["none"],
		complete: "privateBrowserHour",
		uncachedBecause: "the response is chosen by User-Agent behind a public URL; a shared copy would reach people",
	}),
	"proxy/legacy-redirect": policy({
		reason: "Redirect target depends on the mode cookie, so neither browsers nor the CDN may keep it.",
		domains: ["player"],
		complete: "privateNoStore",
		uncachedBecause: "the redirect depends on the visitor's mode cookie",
	}),

	// --- Private and worker-only ---
	"group/auth": policy({
		reason: "Access-key gated group sign-in; never publicly cached.",
		domains: ["player"],
		complete: "privateNoStore",
		uncachedBecause: "group credentials and player data",
		invalid: "privateNoStore",
		error: "privateNoStore",
		notFound: "privateNoStore",
	}),
	"internal/revalidate": policy({
		reason: "Worker-called invalidation; every reply is no-store.",
		domains: ["none"],
		uncachedBecause: "an authenticated worker command, not a read",
	}),
	"season-news": policy({
		reason: "Local-only authoring API for season news entries; a deployed site answers 404.",
		domains: ["none"],
		uncachedBecause: "an authenticated authoring command on a local development server, not a public read",
	}),
	"season-news/status": policy({
		reason: "Local-only admin status change for a season news entry; a deployed site answers 404.",
		domains: ["none"],
		uncachedBecause: "an authenticated admin command on a local development server, not a public read",
	}),
	"internal/warm": policy({
		reason: "Worker-called cache warm; every reply is no-store.",
		domains: ["none"],
		uncachedBecause: "an authenticated worker command, not a read",
	}),
} as const satisfies Record<string, RoutePolicy>;

export type RouteCacheId = keyof typeof ROUTE_CACHE_POLICY;

const CDN_HEADER_NAMES = ["CDN-Cache-Control", "Vercel-CDN-Cache-Control"] as const;

/** The Cache-Control value for a route's outcome. */
export function cacheControl(routeId: RouteCacheId, outcome: CacheOutcome): string {
	const entry: RoutePolicy = ROUTE_CACHE_POLICY[routeId];
	const preset = entry[outcome] ?? (outcome === "unauthorized" ? "privateNoStore" : "noStore");
	return PRESETS[preset];
}

/** Response headers for a route's outcome; spread into the response's other headers. */
export function cacheHeaders(routeId: RouteCacheId, outcome: CacheOutcome): Record<string, string> {
	const value = cacheControl(routeId, outcome);
	const entry: RoutePolicy = ROUTE_CACHE_POLICY[routeId];
	const headers: Record<string, string> = { "Cache-Control": value };
	if (entry.pinCdn) for (const name of CDN_HEADER_NAMES) headers[name] = value;
	return headers;
}

/** Item views with source errors or missing labels stay retryable instead of entering shared caches. */
export function isCompleteItemView(payload: {
	errors?: Record<string, string | null>;
	presentationError?: string;
	bartersError?: string | null;
	craftsError?: string | null;
	itemsError?: string | null;
	pricesError?: string | null;
}): boolean {
	return (
		Object.values(payload.errors ?? {}).every((error) => error === null) &&
		!payload.presentationError &&
		!payload.bartersError &&
		!payload.craftsError &&
		!payload.itemsError &&
		!payload.pricesError
	);
}

/** Convenience for routes whose complete/partial split is one boolean. */
export function completeOr(isComplete: boolean): CacheOutcome {
	return isComplete ? "complete" : "partial";
}

import { revalidatePath, revalidateTag } from "next/cache";
import { isTarkovJsonGameMode, type TarkovJsonGameMode } from "@/lib/game-mode";
import {
	cacheTag,
	catalogVersionTag,
	isCacheDomain,
	priceRowsMemoKey,
	readModelMemoPrefix,
	type CacheDomain,
} from "@/server/db/cache-tags";
import { evictMemoizedReads } from "@/server/db/read-cache";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { SEASON_NEWS_PATHS, SEASON_NEWS_TAG } from "@/server/season-news/tags";
import { internalReply, rejectUnauthorizedInternalCall } from "@/server/internal-auth";

/**
 * Worker-called cache invalidation. The market worker posts `{ mode, domains }` after a push, catalog pass
 * or analysis pass; this drops the matching per-mode tags so the next read refills from Postgres while
 * the database is already awake. Carries no player data and accepts no wildcard: every tag names a mode.
 */
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4096;

const headers = cacheHeaders("internal/revalidate", "complete");
const reply = (status: number, body: unknown) => internalReply(status, body, headers);

/** `{ "scope": "season-news" }`: the news pages' tag, sent after an entry is published or hidden. Not mode-scoped. */
function isSeasonNewsScope(text: string): boolean {
	try {
		return (JSON.parse(text) as { scope?: unknown } | null)?.scope === "season-news";
	} catch {
		return false;
	}
}

function parseBody(text: string): { mode: TarkovJsonGameMode; domains: CacheDomain[] } | null {
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return null;
	}
	if (typeof body !== "object" || body === null) return null;
	const { mode, domains } = body as { mode?: unknown; domains?: unknown };
	if (!isTarkovJsonGameMode(mode)) return null;
	if (!Array.isArray(domains) || domains.length === 0 || domains.length > 8 || !domains.every(isCacheDomain))
		return null;
	return { mode, domains: [...new Set(domains)] };
}

export async function POST(request: Request) {
	const rejected = rejectUnauthorizedInternalCall(request, headers);
	if (rejected) return rejected;

	const text = await request.text();
	if (text.length <= MAX_BODY_BYTES && isSeasonNewsScope(text)) {
		// The tag marks the cached read; the paths cover a page prerendered while that read had failed.
		revalidateTag(SEASON_NEWS_TAG, { expire: 0 });
		for (const path of SEASON_NEWS_PATHS) revalidatePath(path);
		return reply(200, { revalidated: [SEASON_NEWS_TAG] });
	}
	const parsed = text.length <= MAX_BODY_BYTES ? parseBody(text) : null;
	if (!parsed) return reply(400, { error: "invalid-body" });
	const { mode, domains } = parsed;

	const tags: string[] = [];
	if (domains.includes("catalog")) {
		// A version flip must never be served stale; the data tags below may refresh in the background.
		revalidateTag(catalogVersionTag(mode), { expire: 0 });
		evictMemoizedReads((key) => key === `catalog-version:${mode}`);
		tags.push(catalogVersionTag(mode));
	}
	for (const domain of domains) {
		revalidateTag(cacheTag(domain, mode), "max");
		tags.push(cacheTag(domain, mode));
	}
	// Per-instance memos sit in front of the shared cache; drop this instance's copy of the offers.
	if (domains.includes("offers")) evictMemoizedReads((key) => key === `offers:${mode}`);

	// Parsed read-model entries (market, games, status) depend on every domain the push touched.
	evictMemoizedReads((key) => key.startsWith(readModelMemoPrefix(mode)));

	// Whole-mode price rows are built from the prices and analytics (market reference) tags.
	if (domains.includes("prices") || domains.includes("analytics"))
		evictMemoizedReads((key) => key === priceRowsMemoKey(mode));

	return reply(200, { revalidated: tags });
}

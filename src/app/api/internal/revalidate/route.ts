import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { isTarkovJsonGameMode, type TarkovJsonGameMode } from "@/lib/game-mode";
import { cacheTag, catalogVersionTag, isCacheDomain, priceRowsMemoKey, readModelMemoPrefix, type CacheDomain } from "@/server/db/cache-tags";
import { evictMemoizedReads } from "@/server/db/read-cache";

/**
 * Worker-called cache invalidation. The market worker posts `{ mode, domains }` after a push, catalog pass
 * or analysis pass; this drops the matching per-mode tags so the next read refills from Postgres while
 * the database is already awake. Carries no player data and accepts no wildcard: every tag names a mode.
 */
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4096;
const HEADERS = { "Cache-Control": "no-store" };

function reply(status: number, body: unknown) {
	return Response.json(body, { status, headers: HEADERS });
}

function secretMatches(provided: string | null, expected: string): boolean {
	if (!provided) return false;
	// Hash first so the comparison is constant-time regardless of the lengths involved.
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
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
	const expected = process.env.REVALIDATE_SECRET?.trim();
	if (!expected) return reply(503, { error: "unavailable" });
	if (!secretMatches(request.headers.get("x-revalidate-secret"), expected))
		return reply(401, { error: "unauthorized" });

	const text = await request.text();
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
	if (domains.includes("offers"))
		evictMemoizedReads((key) => key === `offers:${mode}`);

	// Parsed read-model entries (market, games, status) depend on every domain the push touched.
	evictMemoizedReads((key) => key.startsWith(readModelMemoPrefix(mode)));

	// Whole-mode price rows are built from the prices and analytics (market reference) tags.
	if (domains.includes("prices") || domains.includes("analytics"))
		evictMemoizedReads((key) => key === priceRowsMemoKey(mode));

	return reply(200, { revalidated: tags });
}

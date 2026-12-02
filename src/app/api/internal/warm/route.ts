import { createHash, timingSafeEqual } from "node:crypto";
import { isTarkovJsonGameMode } from "@/lib/game-mode";

/**
 * Worker-called cache warm-up. The worker posts `{ mode }` after a successful revalidate call; this reads
 * that mode's whole-mode entries so the stale-while-revalidate refill runs here (while Postgres is awake
 * from the push) instead of on the first visitor. Same secret as the revalidate route; no player data.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 1024;
const HEADERS = { "Cache-Control": "no-store" };

function reply(status: number, body: unknown) {
	return Response.json(body, { status, headers: HEADERS });
}

function secretMatches(provided: string | null, expected: string): boolean {
	if (!provided) return false;
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
}

export async function POST(request: Request) {
	const expected = process.env.REVALIDATE_SECRET?.trim();
	if (!expected) return reply(503, { error: "unavailable" });
	if (!secretMatches(request.headers.get("x-revalidate-secret"), expected))
		return reply(401, { error: "unauthorized" });

	const text = await request.text();
	let mode: unknown;
	try {
		mode = text.length <= MAX_BODY_BYTES ? (JSON.parse(text) as { mode?: unknown } | null)?.mode : undefined;
	} catch {
		mode = undefined;
	}
	if (!isTarkovJsonGameMode(mode)) return reply(400, { error: "invalid-body" });

	const { warmModeCaches } = await import("@/server/db/warm-caches");
	const result = await warmModeCaches(mode);
	// A partial warm is still a 200: whatever failed refills on its first visitor read, as before.
	return reply(200, result);
}

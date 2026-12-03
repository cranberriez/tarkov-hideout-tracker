import { isTarkovJsonGameMode } from "@/lib/game-mode";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { internalReply, rejectUnauthorizedInternalCall } from "@/server/internal-auth";

/**
 * Worker-called cache warm-up. The worker posts `{ mode }` after a successful revalidate call; this reads
 * that mode's whole-mode entries so the stale-while-revalidate refill runs here (while Postgres is awake
 * from the push) instead of on the first visitor. Same secret as the revalidate route; no player data.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BODY_BYTES = 1024;
const DEFAULT_MIN_INTERVAL_MS = 30_000;

const headers = cacheHeaders("internal/warm", "complete");
const reply = (status: number, body: unknown) => internalReply(status, body, headers);

/** Last start per mode on this instance; a best-effort brake on a looping or leaked-secret caller. */
const lastWarmStartedAt = new Map<string, number>();

function minIntervalMs(): number {
	const configured = Number(process.env.WARM_MIN_INTERVAL_MS);
	return process.env.WARM_MIN_INTERVAL_MS?.trim() && Number.isFinite(configured) && configured >= 0
		? configured
		: DEFAULT_MIN_INTERVAL_MS;
}

export async function POST(request: Request) {
	const rejected = rejectUnauthorizedInternalCall(request, headers);
	if (rejected) return rejected;

	const text = await request.text();
	let mode: unknown;
	try {
		mode = text.length <= MAX_BODY_BYTES ? (JSON.parse(text) as { mode?: unknown } | null)?.mode : undefined;
	} catch {
		mode = undefined;
	}
	if (!isTarkovJsonGameMode(mode)) return reply(400, { error: "invalid-body" });

	const now = Date.now();
	const wait = (lastWarmStartedAt.get(mode) ?? -Infinity) + minIntervalMs() - now;
	if (wait > 0) {
		// The worker defers its one retry by this long instead of guessing the brake interval.
		const retryAfterSeconds = Math.ceil(wait / 1000);
		const refused = reply(429, { error: "too-frequent", retryAfterSeconds });
		refused.headers.set("Retry-After", String(retryAfterSeconds));
		return refused;
	}
	lastWarmStartedAt.set(mode, now);

	const { warmModeCaches } = await import("@/server/db/warm-caches");
	const result = await warmModeCaches(mode);
	// A partial warm is still a 200: whatever failed refills on its first visitor read, as before.
	return reply(200, result);
}

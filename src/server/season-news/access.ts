import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Authoring is possible only on a local development server: `next dev` (NODE_ENV=development) and not a
 * Vercel runtime. The same predicate decides whether pages show `preview` entries, so a deployed site can
 * never author or display unpublished entries. Read at call time from the runtime env.
 */
export function isNewsAuthoringEnabled(env: Record<string, string | undefined> = process.env): boolean {
	return env.NODE_ENV === "development" && !env.VERCEL;
}

function secretMatches(provided: string | null, expected: string): boolean {
	if (!provided) return false;
	// Hash first so the comparison is constant-time regardless of the lengths involved.
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
}

function bearer(request: Request): string | null {
	const match = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "");
	return match ? match[1].trim() : null;
}

type Role = "agent" | "admin";

/**
 * Guard for the news routes. Order matters: 404 outside local development (the route does not exist
 * there, token or not), 503 when the role's token is unset (or the two tokens are equal, which would let
 * the agent token publish), 401 for a missing or wrong bearer token; null when the caller may proceed.
 */
export function rejectNewsRequest(
	request: Request,
	role: Role,
	respond: (status: number, body: unknown) => Response,
	env: Record<string, string | undefined> = process.env,
): Response | null {
	if (!isNewsAuthoringEnabled(env)) return respond(404, { error: "not-found" });
	const agent = env.NEWS_AGENT_TOKEN?.trim();
	const admin = env.NEWS_ADMIN_TOKEN?.trim();
	const expected = role === "agent" ? agent : admin;
	if (!expected || (agent && admin && agent === admin)) return respond(503, { error: "unavailable" });
	if (!secretMatches(bearer(request), expected)) return respond(401, { error: "unauthorized" });
	return null;
}

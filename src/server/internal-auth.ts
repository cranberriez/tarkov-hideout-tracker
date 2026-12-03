import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/** JSON reply that is never cached; shared by the worker-called internal routes. */
export function internalReply(status: number, body: unknown): Response {
	return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function secretMatches(provided: string | null, expected: string): boolean {
	if (!provided) return false;
	// Hash first so the comparison is constant-time regardless of the lengths involved.
	const digest = (value: string) => createHash("sha256").update(value).digest();
	return timingSafeEqual(digest(provided), digest(expected));
}

/**
 * The shared-secret check for `/api/internal/*`: 503 when `REVALIDATE_SECRET` is unset (the feature is off),
 * 401 with no detail for a missing or wrong `x-revalidate-secret`, and null when the caller may proceed.
 */
export function rejectUnauthorizedInternalCall(request: Request): Response | null {
	const expected = process.env.REVALIDATE_SECRET?.trim();
	if (!expected) return internalReply(503, { error: "unavailable" });
	if (!secretMatches(request.headers.get("x-revalidate-secret"), expected))
		return internalReply(401, { error: "unauthorized" });
	return null;
}

import "server-only";

import type { PostgresDatabase } from "@/server/postgres/connection";
import { isNewsAuthoringEnabled, rejectNewsRequest } from "./access";
import { notifySiteOfNewsChange } from "./notify-site";
import { probeImageSize } from "./probe-image";
import { deleteEntry, getEntry, insertEntry, listEntries, updateEntry, type NewsEntryRow } from "./repository";
import {
	ALL_STATUSES,
	adminStatusSchema,
	bodySchemaForFeed,
	createEntrySchema,
	describeIssues,
	feedSchema,
	patchEntrySchema,
	NEWS_FEED_NEWS,
	type NewsStatus,
	type PreviewGroupBody,
} from "./schemas";

export type NewsApiContext = {
	db: () => PostgresDatabase;
	respond: (status: number, body: unknown) => Response;
	env?: Record<string, string | undefined>;
	/** Ids of the hand-written entries of a feed; create refuses them because a stored copy would never show. */
	staticEntryIds?: (feed: string) => string[];
	probe?: typeof probeImageSize;
	notify?: typeof notifySiteOfNewsChange;
};

const AGENT_EDITABLE: NewsStatus[] = ["draft", "preview"];
const MAX_BODY_BYTES = 256 * 1024;

const view = (row: NewsEntryRow) => ({
	id: row.id,
	feed: row.feed,
	date: row.date,
	status: row.status,
	body: row.body,
	endOfTheLine: row.endOfTheLine,
	createdBy: row.createdBy,
	createdAt: row.createdAt,
	updatedAt: row.updatedAt,
	publishedAt: row.publishedAt,
});

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
	const text = await request.text();
	if (text.length > MAX_BODY_BYTES) return { ok: false };
	try {
		return { ok: true, value: JSON.parse(text) };
	} catch {
		return { ok: false };
	}
}

/**
 * Validates a body against its feed schema, then fills missing preview image sizes by probing the
 * allowlisted URL. An image that cannot be measured is reported, not guessed.
 */
async function prepareBody(
	feed: string,
	input: unknown,
	probe: typeof probeImageSize,
): Promise<{ ok: true; body: unknown } | { ok: false; issues: { path: string; message: string }[] }> {
	const parsed = bodySchemaForFeed(feed).safeParse(input);
	if (!parsed.success) return { ok: false, issues: describeIssues(parsed.error) };
	if (feed === NEWS_FEED_NEWS) return { ok: true, body: parsed.data };
	const group = parsed.data as PreviewGroupBody;
	const issues: { path: string; message: string }[] = [];
	const images = await Promise.all(
		group.images.map(async (image, index) => {
			if (image.width && image.height) return image;
			const size = await probe(image.url);
			if (!size) {
				issues.push({ path: `images.${index}`, message: "width and height missing and could not be read from the image" });
				return image;
			}
			return { ...image, ...size };
		}),
	);
	return issues.length ? { ok: false, issues } : { ok: true, body: { ...group, images } };
}

async function guarded(
	request: Request,
	role: "agent" | "admin",
	ctx: NewsApiContext,
	run: () => Promise<Response>,
): Promise<Response> {
	const rejected = rejectNewsRequest(request, role, ctx.respond, ctx.env);
	if (rejected) return rejected;
	try {
		return await run();
	} catch (error) {
		console.error(`[season-news] request failed: ${error instanceof Error ? error.message : String(error)}`);
		return ctx.respond(500, { error: "database-unavailable" });
	}
}

export function listEntriesRequest(request: Request, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "agent", ctx, async () => {
		const params = new URL(request.url).searchParams;
		const feed = params.get("feed");
		const status = params.get("status");
		if (feed && !feedSchema.safeParse(feed).success) return ctx.respond(400, { error: "invalid-feed" });
		if (status && !ALL_STATUSES.includes(status as NewsStatus)) return ctx.respond(400, { error: "invalid-status" });
		const rows = await listEntries(ctx.db(), { feed: feed ?? undefined, status: (status as NewsStatus) ?? undefined });
		return ctx.respond(200, { entries: rows.map(view) });
	});
}

export function getEntryRequest(request: Request, id: string, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "agent", ctx, async () => {
		const row = await getEntry(ctx.db(), id);
		return row ? ctx.respond(200, { entry: view(row) }) : ctx.respond(404, { error: "not-found" });
	});
}

export function createEntryRequest(request: Request, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "agent", ctx, async () => {
		const json = await readJson(request);
		if (!json.ok) return ctx.respond(400, { error: "invalid-json" });
		const parsed = createEntrySchema.safeParse(json.value);
		if (!parsed.success) return ctx.respond(400, { error: "invalid-entry", issues: describeIssues(parsed.error) });
		const { id, feed, date, status, body, endOfTheLine } = parsed.data;
		if (endOfTheLine && feed !== NEWS_FEED_NEWS) return ctx.respond(400, { error: "invalid-feed" });
		if (ctx.staticEntryIds?.(feed).includes(id)) return ctx.respond(409, { error: "id-matches-static-entry" });
		const prepared = await prepareBody(feed, body, ctx.probe ?? probeImageSize);
		if (!prepared.ok) return ctx.respond(400, { error: "invalid-entry", issues: prepared.issues.map((issue) => ({ ...issue, path: `body.${issue.path}` })) });
		const row = await insertEntry(ctx.db(), { id, feed, date, status, endOfTheLine, body: prepared.body, createdBy: "agent" });
		return row ? ctx.respond(201, { entry: view(row) }) : ctx.respond(409, { error: "id-exists" });
	});
}

export function patchEntryRequest(request: Request, id: string, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "agent", ctx, async () => {
		const json = await readJson(request);
		if (!json.ok) return ctx.respond(400, { error: "invalid-json" });
		const parsed = patchEntrySchema.safeParse(json.value);
		if (!parsed.success) return ctx.respond(400, { error: "invalid-entry", issues: describeIssues(parsed.error) });
		const existing = await getEntry(ctx.db(), id);
		if (!existing) return ctx.respond(404, { error: "not-found" });
		// The agent edits unpublished entries only; a published or hidden entry is jacobv's to change.
		if (existing.status === "published" || existing.status === "hidden") return ctx.respond(409, { error: "entry-locked", status: existing.status });
		const changes: { date?: string; status?: NewsStatus; endOfTheLine?: boolean; body?: unknown } = {};
		if (parsed.data.endOfTheLine !== undefined) {
			if (existing.feed !== NEWS_FEED_NEWS) return ctx.respond(400, { error: "invalid-feed" });
			changes.endOfTheLine = parsed.data.endOfTheLine;
		}
		if (parsed.data.date) changes.date = parsed.data.date;
		if (parsed.data.status) changes.status = parsed.data.status;
		if (parsed.data.body !== undefined) {
			const prepared = await prepareBody(existing.feed, parsed.data.body, ctx.probe ?? probeImageSize);
			if (!prepared.ok) return ctx.respond(400, { error: "invalid-entry", issues: prepared.issues.map((issue) => ({ ...issue, path: `body.${issue.path}` })) });
			changes.body = prepared.body;
		}
		if (Object.keys(changes).length === 0) return ctx.respond(400, { error: "empty-patch" });
		// The status predicate rides in the UPDATE: an entry published after the read above is not touched.
		const row = await updateEntry(ctx.db(), id, changes, AGENT_EDITABLE);
		return row ? ctx.respond(200, { entry: view(row) }) : ctx.respond(409, { error: "entry-locked" });
	});
}

/** The only way to set `published` or `hidden`; needs the admin token. */
export function setStatusRequest(request: Request, id: string, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "admin", ctx, async () => {
		const json = await readJson(request);
		if (!json.ok) return ctx.respond(400, { error: "invalid-json" });
		const parsed = adminStatusSchema.safeParse(json.value);
		if (!parsed.success) return ctx.respond(400, { error: "invalid-status", issues: describeIssues(parsed.error) });
		const row = await updateEntry(ctx.db(), id, { status: parsed.data.status });
		if (!row) return ctx.respond(404, { error: "not-found" });
		// Any admin change can add or remove a public entry (publish, hide, or pull one back to preview).
		const notified = await (ctx.notify ?? notifySiteOfNewsChange)(ctx.env);
		return ctx.respond(200, { entry: view(row), siteRevalidate: notified });
	});
}

export type LocalEntryResult = { ok: true; siteRevalidate: "notified" | "disabled" | "failed" } | { ok: false; error: string };

/** Both server actions must reject deployed requests before touching the database. */
export async function editEntryLocally(
	id: unknown,
	change: { status: unknown } | { endOfTheLine: unknown },
	ctx: Pick<NewsApiContext, "db" | "env" | "notify">,
): Promise<LocalEntryResult> {
	if (!isNewsAuthoringEnabled(ctx.env)) return { ok: false, error: "not-available" };
	if (typeof id !== "string" || !id || id.length > 200) return { ok: false, error: "invalid-id" };
	let changes: { status: NewsStatus } | { endOfTheLine: boolean };
	if ("status" in change) {
		const parsed = adminStatusSchema.safeParse(change);
		if (!parsed.success) return { ok: false, error: "invalid-status" };
		changes = parsed.data;
	} else {
		if (typeof change.endOfTheLine !== "boolean") return { ok: false, error: "invalid-flag" };
		changes = { endOfTheLine: change.endOfTheLine };
	}
	try {
		const row = await updateEntry(ctx.db(), id, changes);
		if (!row) return { ok: false, error: "not-found" };
		return { ok: true, siteRevalidate: await (ctx.notify ?? notifySiteOfNewsChange)(ctx.env) };
	} catch (error) {
		console.error(`[season-news] local edit failed: ${error instanceof Error ? error.message : String(error)}`);
		return { ok: false, error: "database-unavailable" };
	}
}

/** Local-only cleanup for the admin: removes a row outright. */
export function deleteEntryRequest(request: Request, id: string, ctx: NewsApiContext): Promise<Response> {
	return guarded(request, "admin", ctx, async () => {
		if (!(await deleteEntry(ctx.db(), id))) return ctx.respond(404, { error: "not-found" });
		return ctx.respond(200, { deleted: id, siteRevalidate: await (ctx.notify ?? notifySiteOfNewsChange)(ctx.env) });
	});
}

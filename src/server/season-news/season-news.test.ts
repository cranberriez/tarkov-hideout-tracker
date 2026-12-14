import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { createJiti } from "jiti";

const require = createRequire(import.meta.url);
const stubDir = mkdtempSync(path.join(tmpdir(), "season-news-stub-"));
const stubPath = path.join(stubDir, "next-cache.mjs");
writeFileSync(stubPath, "export const unstable_cache = (fn) => fn;\n");
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
		"next/cache": stubPath,
	},
});
const api = await jiti.import<typeof import("./api")>("./api.ts");
const access = await jiti.import<typeof import("./access")>("./access.ts");
const schemas = await jiti.import<typeof import("./schemas")>("./schemas.ts");
const actions = await jiti.import<typeof import("../../app/season/components/news-actions")>("../../app/season/components/news-actions.ts");
const read = await jiti.import<typeof import("./read")>("./read.ts");
const { notifySiteOfNewsChange } = await jiti.import<typeof import("./notify-site")>("./notify-site.ts");
const repository = await jiti.import<typeof import("./repository")>("./repository.ts");
const probe = await jiti.import<typeof import("./probe-image")>("./probe-image.ts");
const { postgresSchema } = await jiti.import<typeof import("../postgres/schema")>("../postgres/schema.ts");
const { postgresFixture } = require("../../../db-scripts/lib/test-postgres.mjs") as {
	postgresFixture: () => Promise<{ pool: import("pg").Pool; close: () => Promise<void> }>;
};

const AGENT = "agent-token-for-tests";
const ADMIN = "admin-token-for-tests";
const devEnv = { NODE_ENV: "development", NEWS_AGENT_TOKEN: AGENT, NEWS_ADMIN_TOKEN: ADMIN };
const respond = (status: number, body: unknown) => Response.json(body, { status });
const noDb = () => {
	throw new Error("the database must not be reached");
};
const request = (url: string, method: string, token: string | null, body?: unknown) =>
	new Request(`http://localhost${url}`, {
		method,
		headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
	});

const newsBody = {
	title: "FAMAS preview",
	sources: [{ label: "Nikita on X", href: "https://x.com/nikgeneburn/status/1" }],
	media: [
		{
			kind: "image",
			src: "https://pbs.twimg.com/media/abc?format=jpg&name=large",
			thumbnail: "https://pbs.twimg.com/media/abc?format=jpg&name=small",
			label: "FAMAS preview",
		},
	],
};
const entry = { id: "famas-preview", feed: "season-2-news", date: "2026-11-27", body: newsBody };

test.after(() => rmSync(stubDir, { recursive: true, force: true }));

test("news refresh uses only the configured sites and sends the same scope to each distinct URL", async () => {
	const primary = "https://example.org/api/internal/revalidate";
	const alternate = "https://staging.example.net/api/internal/revalidate";
	const third = "https://dev.example.org/api/internal/revalidate";
	const env = { SITE_REVALIDATE_URL: primary, NEWS_EXTRA_REVALIDATE_URLS: ` ${alternate}, ,${third},${alternate},`, REVALIDATE_SECRET: "secret" };
	const calls: string[] = [];
	const send: typeof fetch = async (url, init) => {
		calls.push(String(url));
		assert.equal(init?.method, "POST");
		assert.equal(init?.redirect, "error");
		assert.equal(new Headers(init?.headers).get("x-revalidate-secret"), "secret");
		assert.equal(init?.body, JSON.stringify({ scope: "season-news" }));
		return new Response();
	};
	assert.equal(await notifySiteOfNewsChange({ ...env, REVALIDATE_SECRET: "" }, send), "disabled");
	assert.equal(await notifySiteOfNewsChange({ REVALIDATE_SECRET: "secret" }, send), "disabled");
	assert.deepEqual(calls, []);
	assert.equal(await notifySiteOfNewsChange(env, send), "notified");
	assert.deepEqual(calls.splice(0), [primary, alternate, third]);
	assert.equal(await notifySiteOfNewsChange({ ...env, NEWS_EXTRA_REVALIDATE_URLS: " " + primary }, send), "notified");
	assert.deepEqual(calls.splice(0), [primary]);
	assert.equal(await notifySiteOfNewsChange({ ...env, NEWS_EXTRA_REVALIDATE_URLS: undefined }, send), "notified");
	assert.deepEqual(calls.splice(0), [primary]);
	assert.equal(await notifySiteOfNewsChange({ ...env, SITE_REVALIDATE_URL: "" }, send), "notified");
	assert.deepEqual(calls, [alternate, third]);
});

test("one failed news refresh still attempts the other site and reports failure", async () => {
	const env = { SITE_REVALIDATE_URL: "https://one.test", NEWS_EXTRA_REVALIDATE_URLS: "https://two.test", REVALIDATE_SECRET: "secret" };
	for (const broken of [env.SITE_REVALIDATE_URL, env.NEWS_EXTRA_REVALIDATE_URLS]) {
		const calls: string[] = [];
		const result = await notifySiteOfNewsChange(env, async (url) => {
			calls.push(String(url));
			if (url !== broken) return new Response();
			if (broken === env.SITE_REVALIDATE_URL) throw new Error("offline");
			return new Response(null, { status: 503 });
		});
		assert.deepEqual(calls, [env.SITE_REVALIDATE_URL, env.NEWS_EXTRA_REVALIDATE_URLS]);
		assert.equal(result, "failed");
	}
});

test("the news routes answer 404 on Vercel or outside development, even with a valid token", async () => {
	for (const env of [
		{ ...devEnv, VERCEL: "1" },
		{ ...devEnv, NODE_ENV: "production" },
		{ ...devEnv, NODE_ENV: "test" },
	]) {
		const ctx = { db: noDb, respond, env };
		assert.equal((await api.listEntriesRequest(request("/api/season-news", "GET", AGENT), ctx)).status, 404);
		assert.equal((await api.createEntryRequest(request("/api/season-news", "POST", AGENT, entry), ctx)).status, 404);
		assert.equal((await api.setStatusRequest(request("/x", "POST", ADMIN, { status: "published" }), "a", ctx)).status, 404);
	}
});

test("the agent token cannot publish or hide; missing tokens are 503, wrong ones 401", async () => {
	const ctx = { db: noDb, respond, env: devEnv };
	// Admin path with the agent token.
	assert.equal((await api.setStatusRequest(request("/x", "POST", AGENT, { status: "published" }), "a", ctx)).status, 401);
	assert.equal((await api.setStatusRequest(request("/x", "POST", null, { status: "published" }), "a", ctx)).status, 401);
	// Agent path cannot set a public status: rejected by validation before any write.
	for (const status of ["published", "hidden"]) {
		assert.equal((await api.createEntryRequest(request("/api/season-news", "POST", AGENT, { ...entry, status }), ctx)).status, 400);
	}
	const patch = await api.patchEntryRequest(request("/api/season-news/a", "PATCH", AGENT, { status: "published" }), "a", ctx);
	assert.equal(patch.status, 400);
	// Admin token on the agent path is also refused.
	assert.equal((await api.listEntriesRequest(request("/api/season-news", "GET", ADMIN), ctx)).status, 401);
	// Unset token: the feature is off. Equal tokens: refused so the agent token cannot publish.
	assert.equal((await api.listEntriesRequest(request("/", "GET", AGENT), { db: noDb, respond, env: { NODE_ENV: "development" } })).status, 503);
	const same = { NODE_ENV: "development", NEWS_AGENT_TOKEN: AGENT, NEWS_ADMIN_TOKEN: AGENT };
	assert.equal((await api.setStatusRequest(request("/x", "POST", AGENT, { status: "published" }), "a", { db: noDb, respond, env: same })).status, 503);
});

test("the guard is development-only and not Vercel", () => {
	assert.equal(access.isNewsAuthoringEnabled({ NODE_ENV: "development" }), true);
	assert.equal(access.isNewsAuthoringEnabled({ NODE_ENV: "development", VERCEL: "1" }), false);
	assert.equal(access.isNewsAuthoringEnabled({ NODE_ENV: "production" }), false);
	assert.deepEqual(read.visibleStatuses({ NODE_ENV: "production" }), ["published"]);
	assert.deepEqual(read.visibleStatuses({ NODE_ENV: "development", VERCEL: "1" }), ["published"]);
	assert.deepEqual(read.visibleStatuses({ NODE_ENV: "development" }), ["published", "preview"]);
});

test("off-allowlist media and source URLs are rejected", async () => {
	const ctx = { db: noDb, respond, env: devEnv };
	const bad = (patch: Record<string, unknown>) => ({ ...entry, body: { ...newsBody, ...patch } });
	for (const body of [
		bad({ media: [{ ...newsBody.media[0], src: "https://evil.example/a.jpg" }] }),
		bad({ media: [{ ...newsBody.media[0], src: "http://pbs.twimg.com/media/abc" }] }),
		bad({ media: [{ ...newsBody.media[0], thumbnail: "https://pbs.twimg.com.evil.example/a.jpg" }] }),
		bad({ media: [{ ...newsBody.media[0], src: "https://user:pw@pbs.twimg.com/a.jpg" }] }),
		bad({ sources: [{ label: "x", href: "https://example.com/post" }] }),
		bad({ media: [{ ...newsBody.media[0], src: "https://pbs.twimg.com:8443/media/abc" }] }),
		bad({ albums: [{ label: "Empty", media: [] }] }),
		bad({ media: [{ kind: "video", href: "https://example.com/v.mp4", thumbnail: newsBody.media[0].thumbnail, label: "v" }] }),
	]) {
		const response = await api.createEntryRequest(request("/api/season-news", "POST", AGENT, body), ctx);
		assert.equal(response.status, 400, JSON.stringify(body).slice(0, 120));
		assert.ok(((await response.json()) as { issues: unknown[] }).issues.length > 0);
	}
	assert.equal(schemas.seasonNewsBodySchema.safeParse(newsBody).success, true);
	assert.equal(
		schemas.seasonMediaSchema.safeParse({ kind: "video", href: "https://video.twimg.com/ext_tw_video/1/vid/a.mp4", thumbnail: newsBody.media[0].thumbnail, label: "v" }).success,
		true,
	);
});

test("image sizes are read from JPEG, PNG and WebP headers", () => {
	const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x09, 0x18, 0, 0, 0x05, 0x19]);
	assert.deepEqual(probe.imageDimensions(png), { width: 2328, height: 1305 });
	const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x05, 0x19, 0x09, 0x18, 3, 0, 0, 0]);
	assert.deepEqual(probe.imageDimensions(jpeg), { width: 2328, height: 1305 });
	const riff = (kind: string, fill: (view: DataView) => void) => {
		const bytes = new Uint8Array(40);
		bytes.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
		bytes.set([..."WEBP"].map((c) => c.charCodeAt(0)), 8);
		bytes.set([...kind].map((c) => c.charCodeAt(0)), 12);
		fill(new DataView(bytes.buffer));
		return bytes;
	};
	// VP8X stores width-1 and height-1 as 24-bit little-endian values.
	const vp8x = riff("VP8X", (view) => {
		view.setUint32(24, 2327, true);
		view.setUint32(26, 1304 << 8, true);
	});
	assert.deepEqual(probe.imageDimensions(vp8x), { width: 2328, height: 1305 });
	const vp8 = riff("VP8 ", (view) => {
		view.setUint16(26, 640, true);
		view.setUint16(28, 480, true);
	});
	assert.deepEqual(probe.imageDimensions(vp8), { width: 640, height: 480 });
	const gif = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0, 0, 0]);
	assert.deepEqual(probe.imageDimensions(gif), { width: 320, height: 240 });
	assert.equal(probe.imageDimensions(Uint8Array.from([1, 2, 3, 4])), null);
});

test("create refuses an id that matches a static entry", async () => {
	const ctx = { db: noDb, respond, env: devEnv, staticEntryIds: () => ["famas-preview"] };
	const response = await api.createEntryRequest(request("/api/season-news", "POST", AGENT, entry), ctx);
	assert.equal(response.status, 409);
	assert.equal(((await response.json()) as { error: string }).error, "id-matches-static-entry");
});

test("a preview image without a size is measured by the probe; one that cannot be measured is reported", async () => {
	const group = (url: string) => ({
		...{ id: "p", feed: "preview:end-of-the-line", date: "2026-12-01" },
		body: { title: "T", source: { url: "https://x.com/a/status/1", publisher: "N" }, images: [{ url, sourceUrl: "https://x.com/a/status/1" }] },
	});
	const stored: unknown[] = [];
	const db = () => {
		throw new Error("stop after validation");
	};
	const ctx = { db, respond, env: devEnv, probe: async () => ({ width: 100, height: 50 }) };
	await api.createEntryRequest(request("/", "POST", AGENT, group("https://pbs.twimg.com/media/a.jpg")), ctx).then((r) => stored.push(r.status));
	assert.deepEqual(stored, [500], "validation and probing passed and the write was attempted");
	const unreadable = await api.createEntryRequest(request("/", "POST", AGENT, group("https://pbs.twimg.com/media/a.jpg")), { ...ctx, probe: async () => null });
	assert.equal(unreadable.status, 400);
});

test("a database failure leaves the page with its static entries", async (t) => {
	const previous = { ...process.env };
	t.after(() => {
		for (const key of ["NODE_ENV", "DATABASE_URL", "NEWS_DATABASE_URL", "VERCEL"]) {
			if (previous[key] === undefined) delete process.env[key];
			else process.env[key] = previous[key];
		}
	});
	(process.env as Record<string, string>).NODE_ENV = "production";
	delete process.env.VERCEL;
	delete process.env.NEWS_DATABASE_URL;
	process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:1/none";
	const errors: unknown[] = [];
	const original = console.error;
	console.error = (...args: unknown[]) => void errors.push(args);
	try {
		assert.deepEqual(await read.readFeedOrEmpty("season-2-news"), []);
	} finally {
		console.error = original;
	}
	assert.equal(errors.length, 1, "logged once");
	const merged = read.mergeEntries([{ id: "b", date: "2026-12-01" }, { id: "a", date: "2026-11-01" }], []);
	assert.deepEqual(merged.map((item) => item.id), ["b", "a"]);
	const withStored = read.mergeEntries([{ id: "a", date: "2026-11-01" }], [{ id: "a", date: "2026-12-09" }, { id: "n", date: "2026-12-09" }]);
	assert.deepEqual(withStored.map((item) => item.id), ["n", "a"], "a stored id never replaces a static one");
});

test(
	"stored entries: only published outside development, preview in development, skipped when invalid",
	{ skip: !process.env.TEST_DATABASE_URL },
	async () => {
		const fixture = await postgresFixture();
		const db = drizzle(fixture.pool, { schema: postgresSchema });
		try {
			const ctx = { db: () => db, respond, env: devEnv, notify: async () => "disabled" as const };
			const create = (id: string, status: string) =>
				api.createEntryRequest(request("/", "POST", AGENT, { ...entry, id, status }), ctx);
			assert.equal((await create("draft-one", "draft")).status, 201);
			assert.equal((await create("preview-one", "preview")).status, 201);
			assert.equal((await create("preview-two", "preview")).status, 201);
			assert.equal((await create("preview-two", "preview")).status, 409, "an existing id is edited, not duplicated");
			assert.equal(
				(await api.setStatusRequest(request("/", "POST", ADMIN, { status: "published" }), "preview-two", ctx)).status,
				200,
			);
			await repository.insertEntry(db, { id: "broken", feed: "season-2-news", date: "2026-11-01", status: "preview", body: { title: 1 }, createdBy: "test" });
			await db.update(postgresSchema.seasonNewsEntries).set({ status: "published" }).where(
				(await import("drizzle-orm")).eq(postgresSchema.seasonNewsEntries.id, "broken"),
			);

			const ids = async (env: Record<string, string>, endOfTheLineOnly = false) =>
				(await read.readVisibleEntries("season-2-news", db, env, { endOfTheLineOnly })).map((item) => item.id);
			assert.deepEqual(await ids({ NODE_ENV: "production" }), ["preview-two"]);
			assert.deepEqual(await ids({ NODE_ENV: "development", VERCEL: "1" }), ["preview-two"]);
			assert.deepEqual((await ids({ NODE_ENV: "development" })).sort(), ["preview-one", "preview-two"]);
			assert.deepEqual(await ids(devEnv, true), []);
			const flag = (endOfTheLine: boolean) =>
				api.patchEntryRequest(request("/", "PATCH", AGENT, { endOfTheLine }), "preview-one", ctx);
			assert.equal((await flag(true)).status, 200);
			assert.deepEqual(await ids(devEnv, true), ["preview-one"]);
			assert.deepEqual(await ids({ NODE_ENV: "production" }, true), []);
			const published = await repository.getEntry(db, "preview-two");
			assert.equal((await api.editEntryLocally("preview-two", { endOfTheLine: true }, ctx)).ok, true);
			assert.deepEqual(await ids({ NODE_ENV: "production" }, true), ["preview-two"]);
			assert.deepEqual((await repository.getEntry(db, "preview-two"))?.publishedAt, published?.publishedAt);
			assert.equal((await flag(false)).status, 200);
			assert.deepEqual(await ids(devEnv, true), ["preview-two"]);
			assert.equal((await api.editEntryLocally("preview-two", { endOfTheLine: false }, ctx)).ok, true);
			assert.deepEqual(await ids(devEnv, true), []);
			const flagged = { ...entry, id: "new-map-post", status: "preview", endOfTheLine: true };
			const created = await api.createEntryRequest(request("/", "POST", AGENT, flagged), ctx);
			assert.equal((await created.json()).entry.endOfTheLine, true);
			assert.deepEqual(await ids(devEnv, true), ["new-map-post"]);

			// A published entry is locked against agent edits.
			const locked = await api.patchEntryRequest(request("/", "PATCH", AGENT, { body: newsBody }), "preview-two", ctx);
			assert.equal(locked.status, 409);
			assert.equal((await api.patchEntryRequest(request("/", "PATCH", AGENT, { date: "2026-11-28" }), "preview-one", ctx)).status, 200);

			// Race: the entry is published after the agent's status read but before its UPDATE. The
			// predicate in the UPDATE matches nothing, so the live entry is untouched.
			const raced = await repository.updateEntry(db, "preview-two", { status: "draft" }, ["draft", "preview"]);
			assert.equal(raced, null);
			assert.equal((await repository.getEntry(db, "preview-two"))?.status, "published");
			assert.equal((await repository.updateEntry(db, "preview-one", { status: "draft" }, ["draft", "preview"]))?.status, "draft");
		} finally {
			await fixture.close();
		}
	},
);

test("the map flag accepts booleans only and cannot link a screenshot group", async () => {
	const ctx = { db: noDb, respond, env: devEnv };
	assert.equal(schemas.patchEntrySchema.safeParse({ endOfTheLine: "false" }).success, false);
	assert.equal(schemas.createEntrySchema.parse(entry).endOfTheLine, false);
	const group = { ...entry, feed: "preview:end-of-the-line", endOfTheLine: true };
	assert.equal((await api.createEntryRequest(request("/", "POST", AGENT, group), ctx)).status, 400);
	assert.deepEqual(await api.editEntryLocally("any", { endOfTheLine: 1 }, ctx), { ok: false, error: "invalid-flag" });
});

test("local news actions refuse outside local development", async () => {
	const refused = { ok: false, error: "not-available" };
	for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "development", VERCEL: "1" }]) {
		assert.deepEqual(await api.editEntryLocally("any", { status: "published" }, { db: noDb, env }), refused);
	}
	const previous = process.env.NODE_ENV;
	const env = process.env as Record<string, string | undefined>;
	env.NODE_ENV = "production";
	try {
		assert.deepEqual(await actions.setEndOfTheLineAction("any", true), refused);
		assert.deepEqual(await actions.setEntryStatusAction("any", "published"), refused, "the action itself never reaches the database");
	} finally {
		env.NODE_ENV = previous;
	}
	assert.deepEqual(await api.editEntryLocally("any", { status: "bogus" }, { db: noDb, env: { NODE_ENV: "development" } }), { ok: false, error: "invalid-status" });
});

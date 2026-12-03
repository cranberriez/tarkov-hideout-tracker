import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createJiti } from "jiti";

// The brake is tested without reading anything, so the warm itself is a stub.
const stubDir = mkdtempSync(path.join(tmpdir(), "warm-route-stub-"));
const warmStub = path.join(stubDir, "warm-caches.mjs");
writeFileSync(warmStub, "export async function warmModeCaches(mode) { return { mode, refills: 0 }; }\n");

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@/server/db/warm-caches": warmStub,
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
	},
});
const { POST } = await jiti.import<typeof import("./route")>("./route.ts");

function post(body: string, secret?: string) {
	return POST(
		new Request("http://localhost/api/internal/warm", {
			method: "POST",
			headers: secret === undefined ? {} : { "x-revalidate-secret": secret },
			body,
		}),
	);
}

// Every rejected request returns before the route touches a cache or a database.
test("warm route needs the shared secret and a known mode before it reads anything", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
	});
	const body = JSON.stringify({ mode: "pve" });

	delete process.env.REVALIDATE_SECRET;
	assert.equal((await post(body, "anything")).status, 503, "unset secret");

	process.env.REVALIDATE_SECRET = "s3cret";
	assert.equal((await post(body)).status, 401, "missing header");
	assert.equal((await post(body, "wrong")).status, 401, "wrong secret");
	for (const bad of [
		"{",
		"null",
		"{}",
		JSON.stringify({ mode: "all" }),
		JSON.stringify({ mode: "pvp" }),
		"x".repeat(2000),
	])
		assert.equal((await post(bad, "s3cret")).status, 400, bad.slice(0, 20));
});

test("a second warm for the same mode inside the minimum interval is turned away", async (t) => {
	const previous = { secret: process.env.REVALIDATE_SECRET, interval: process.env.WARM_MIN_INTERVAL_MS };
	t.after(() => {
		for (const [name, value] of [
			["REVALIDATE_SECRET", previous.secret],
			["WARM_MIN_INTERVAL_MS", previous.interval],
		])
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
	});
	process.env.REVALIDATE_SECRET = "s3cret";
	process.env.WARM_MIN_INTERVAL_MS = "60000";
	const first = await post(JSON.stringify({ mode: "pvp-season" }), "s3cret");
	assert.equal(first.status, 200);
	const second = await post(JSON.stringify({ mode: "pvp-season" }), "s3cret");
	assert.equal(second.status, 429);
	assert.ok(Number(second.headers.get("retry-after")) > 0);
	assert.ok(((await second.json()) as { retryAfterSeconds: number }).retryAfterSeconds > 0);
	assert.equal(
		(await post(JSON.stringify({ mode: "pve" }), "s3cret")).status,
		200,
		"other modes have their own interval",
	);
});

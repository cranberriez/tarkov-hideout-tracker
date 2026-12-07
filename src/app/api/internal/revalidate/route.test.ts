import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createJiti } from "jiti";

type Call = [tag: string, profile: unknown];
const g = globalThis as typeof globalThis & { __revalidateCalls?: Call[] };

const stubDir = mkdtempSync(path.join(tmpdir(), "revalidate-route-stub-"));
const stubPath = path.join(stubDir, "next-cache.mjs");
writeFileSync(
	stubPath,
	"export function revalidateTag(tag, profile) { globalThis.__revalidateCalls.push([tag, profile]); }\n" +
		"export function revalidatePath(path) { globalThis.__revalidateCalls.push([`path:${path}`]); }\n",
);

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
		"next/cache": stubPath,
	},
});
const { POST } = await jiti.import<typeof import("./route")>("./route.ts");
const { memoizedRead } = await jiti.import<typeof import("../../../../server/db/read-cache")>(
	"../../../../server/db/read-cache.ts",
);
const { priceRowsMemoKey, readModelMemoKey } = await jiti.import<typeof import("../../../../server/db/cache-tags")>(
	"../../../../server/db/cache-tags.ts",
);

function post(body: unknown, secret?: string) {
	return POST(
		new Request("http://localhost/api/internal/revalidate", {
			method: "POST",
			headers: secret === undefined ? {} : { "x-revalidate-secret": secret },
			body: typeof body === "string" ? body : JSON.stringify(body),
		}),
	);
}

test("revalidate route authenticates, validates and invalidates only the named mode's tags", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
		delete g.__revalidateCalls;
		rmSync(stubDir, { recursive: true, force: true });
	});
	g.__revalidateCalls = [];

	delete process.env.REVALIDATE_SECRET;
	assert.equal((await post({ mode: "pve", domains: ["prices"] }, "anything")).status, 503, "unset secret");

	process.env.REVALIDATE_SECRET = "s3cret";
	assert.equal((await post({ mode: "pve", domains: ["prices"] })).status, 401, "missing header");
	assert.equal((await post({ mode: "pve", domains: ["prices"] }, "wrong")).status, 401, "wrong secret");
	assert.deepEqual(g.__revalidateCalls, [], "nothing invalidated before auth passes");

	for (const bad of [
		"not json",
		{ mode: "all", domains: ["prices"] },
		{ mode: "pve", domains: [] },
		{ mode: "pve", domains: ["*"] },
		{ mode: "pve" },
	]) {
		assert.equal((await post(bad, "s3cret")).status, 400, JSON.stringify(bad));
	}
	assert.deepEqual(g.__revalidateCalls, []);

	const ok = await post({ mode: "pve", domains: ["prices", "prices", "catalog"] }, "s3cret");
	assert.equal(ok.status, 200);
	assert.deepEqual(g.__revalidateCalls, [
		["catalog-version:pve", { expire: 0 }],
		["prices:pve", "max"],
		["catalog:pve", "max"],
	]);

	// Idempotent: a repeat makes the same calls and still succeeds.
	g.__revalidateCalls = [];
	assert.equal((await post({ mode: "pve", domains: ["offers", "analytics"] }, "s3cret")).status, 200);
	assert.deepEqual(g.__revalidateCalls, [
		["offers:pve", "max"],
		["analytics:pve", "max"],
	]);
	assert.ok(
		g.__revalidateCalls.every(([tag]) => tag.endsWith(":pve")),
		"no other mode is touched",
	);
});

test("prices and analytics pushes evict only the named mode's price-row memo", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	process.env.REVALIDATE_SECRET = "s3cret";
	g.__revalidateCalls = [];
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
		delete g.__revalidateCalls;
	});
	const fills: string[] = [];
	const read = (mode: "pve" | "regular") =>
		memoizedRead(priceRowsMemoKey(mode), 60_000, async () => {
			fills.push(mode);
			return mode;
		});
	await Promise.all([read("pve"), read("regular")]);
	await Promise.all([read("pve"), read("regular")]);
	assert.deepEqual(fills, ["pve", "regular"], "the memo serves repeat reads");

	await post({ mode: "pve", domains: ["offers"] }, "s3cret");
	await read("pve");
	assert.deepEqual(fills, ["pve", "regular"], "an offers push leaves price rows alone");

	await post({ mode: "pve", domains: ["prices"] }, "s3cret");
	await Promise.all([read("pve"), read("regular")]);
	assert.deepEqual(fills, ["pve", "regular", "pve"], "a prices push refills only that mode");

	await post({ mode: "pve", domains: ["analytics"] }, "s3cret");
	await read("pve");
	assert.deepEqual(fills, ["pve", "regular", "pve", "pve"], "market references ride on the analytics tag");
});

test("any push evicts only the named mode's read-model memos", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	process.env.REVALIDATE_SECRET = "s3cret";
	g.__revalidateCalls = [];
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
		delete g.__revalidateCalls;
	});
	const fills: string[] = [];
	const read = (mode: "pve" | "regular", name = "market") =>
		memoizedRead(readModelMemoKey(name, mode), 60_000, async () => {
			fills.push(`${name}:${mode}`);
			return mode;
		});
	await Promise.all([read("pve"), read("pve", "status-prices"), read("regular")]);
	await post({ mode: "pve", domains: ["prices"] }, "s3cret");
	await Promise.all([read("pve"), read("pve", "status-prices"), read("regular")]);
	assert.deepEqual(fills, ["market:pve", "status-prices:pve", "market:regular", "market:pve", "status-prices:pve"]);
});

test("the season-news scope refreshes the news tag and pages without a mode", async (t) => {
	const previous = process.env.REVALIDATE_SECRET;
	process.env.REVALIDATE_SECRET = "s3cret";
	g.__revalidateCalls = [];
	t.after(() => {
		if (previous === undefined) delete process.env.REVALIDATE_SECRET;
		else process.env.REVALIDATE_SECRET = previous;
		delete g.__revalidateCalls;
	});
	assert.equal((await post({ scope: "season-news" })).status, 401, "still needs the secret");
	assert.deepEqual(g.__revalidateCalls, []);
	assert.equal((await post({ scope: "season-news" }, "s3cret")).status, 200);
	assert.deepEqual(g.__revalidateCalls, [
		["season-news", { expire: 0 }],
		["path:/season/2/news"],
		["path:/season/preview/end-of-the-line"],
	]);
	assert.equal((await post({ scope: "everything" }, "s3cret")).status, 400);
});

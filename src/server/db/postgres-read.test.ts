import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createJiti } from "jiti";
import { DatabaseTransientReadError } from "./errors";

type CacheStub = { entries: Map<string, unknown>; insideCachedScope: boolean };
const g = globalThis as typeof globalThis & { __nextCacheStub?: CacheStub; __tarkovPostgresDb?: unknown };

// Stand-in for next/cache: a tagged data cache whose revalidateTag fails inside cached scopes, as Next's does.
const stubDir = mkdtempSync(path.join(tmpdir(), "next-cache-stub-"));
const stubPath = path.join(stubDir, "next-cache.mjs");
writeFileSync(
	stubPath,
	`const stub = () => globalThis.__nextCacheStub;
export function unstable_cache(read, keys) {
	return async () => {
		const key = JSON.stringify(keys);
		if (!stub().entries.has(key)) stub().entries.set(key, await read());
		return stub().entries.get(key);
	};
}
export function revalidateTag() {
	if (stub().insideCachedScope) throw new Error("revalidateTag used inside unstable_cache");
	stub().entries.clear();
}
`,
);

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
		"next/cache": stubPath,
	},
});
const { assertCatalogVersion, getCatalogVersion, withCatalogVersion } =
	await jiti.import<typeof import("./postgres-read")>("./postgres-read.ts");
const { evictMemoizedReads } = await jiti.import<typeof import("./read-cache")>("./read-cache.ts");

test.after(() => rmSync(stubDir, { recursive: true, force: true }));

test("a version mismatch seen inside a cached scope self-heals on the next version read", async (t) => {
	t.after(() => {
		delete g.__nextCacheStub;
		delete g.__tarkovPostgresDb;
		evictMemoizedReads(() => true);
	});
	let contentVersion = 3;
	g.__tarkovPostgresDb = {
		select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ contentVersion }] }) }) }),
	};
	const stub: CacheStub = (g.__nextCacheStub = { entries: new Map(), insideCachedScope: false });
	const expireMemo = () => evictMemoizedReads(() => true);

	assert.equal(await getCatalogVersion("regular"), "3");
	contentVersion = 4;
	stub.insideCachedScope = true;
	await assert.rejects(assertCatalogVersion("regular", "3"), DatabaseTransientReadError);
	assert.equal(await getCatalogVersion("regular"), "4", "bypasses the stale tagged entry");
	assert.deepEqual([...stub.entries.values()], ["3"], "revalidation still disallowed");

	stub.insideCachedScope = false;
	expireMemo();
	assert.equal(await getCatalogVersion("regular"), "4");
	assert.equal(stub.entries.size, 0, "tag revalidated once a scope allows it");
	expireMemo();
	assert.equal(await getCatalogVersion("regular"), "4");
	assert.deepEqual([...stub.entries.values()], ["4"], "back on the tagged cache");
});

test("retry a whole pinned operation once, including when a query reports a partial result", async (t) => {
	t.after(() => {
		delete g.__nextCacheStub;
		delete g.__tarkovPostgresDb;
		evictMemoizedReads(() => true);
	});
	let contentVersion = 10;
	let reads = 0;
	g.__tarkovPostgresDb = {
		select: () => ({
			from: () => ({
				where: () => ({
					limit: async () => {
						reads++;
						return [{ contentVersion }];
					},
				}),
			}),
		}),
	};
	const stub: CacheStub = (g.__nextCacheStub = { entries: new Map(), insideCachedScope: false });
	await getCatalogVersion("pve");
	await getCatalogVersion("regular");
	assert.equal(await withCatalogVersion("regular", async (version) => version), "10");
	assert.equal(reads, 2, "warm reads reuse the memo");
	for (const partial of [true, false]) {
		const previous = String(contentVersion++);
		const attempts: string[] = [];
		const result = await withCatalogVersion("regular", async (version) => {
			attempts.push(version);
			stub.insideCachedScope = true;
			try {
				await assertCatalogVersion("regular", version);
			} catch (error) {
				if (partial) return { version, items: null };
				throw error;
			} finally {
				stub.insideCachedScope = false;
			}
			return { version, items: [version] };
		});
		assert.deepEqual(attempts, [previous, String(contentVersion)]);
		assert.deepEqual(result, { version: String(contentVersion), items: [String(contentVersion)] });
		assert.equal(await getCatalogVersion("pve"), "10");
	}
	let attempts = 0;
	await assert.rejects(
		withCatalogVersion("regular", async (version) => {
			attempts++;
			contentVersion++;
			await assertCatalogVersion("regular", version);
		}),
		DatabaseTransientReadError,
	);
	assert.equal(attempts, 2, "a second mismatch remains visible");
	attempts = 0;
	await assert.rejects(
		withCatalogVersion("regular", async () => {
			attempts++;
			throw new Error("unavailable");
		}),
		/unavailable/,
	);
	assert.equal(attempts, 1);
});

test("development ignores persistent version entries after the instance memo expires", async (t) => {
	const env: Record<string, string | undefined> = process.env;
	const previous = env.NODE_ENV;
	t.after(() => {
		if (previous === undefined) delete env.NODE_ENV;
		else env.NODE_ENV = previous;
		delete g.__nextCacheStub;
		delete g.__tarkovPostgresDb;
		evictMemoizedReads(() => true);
	});
	let contentVersion = 20;
	g.__nextCacheStub = { entries: new Map(), insideCachedScope: false };
	g.__tarkovPostgresDb = {
		select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ contentVersion }] }) }) }),
	};
	assert.equal(await getCatalogVersion("pvp-season"), "20");
	contentVersion++;
	evictMemoizedReads(() => true);
	env.NODE_ENV = "development";
	assert.equal(await getCatalogVersion("pvp-season"), "21");
});

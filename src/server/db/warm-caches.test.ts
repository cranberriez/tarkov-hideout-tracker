import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import path from "node:path";
import test, { mock } from "node:test";
import { createJiti } from "jiti";

// Next's server runtime installs this global before it loads the work store; a bare test process does not,
// so the store is imported only after it is set.
(globalThis as { AsyncLocalStorage?: unknown }).AsyncLocalStorage ??= AsyncLocalStorage;
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external");

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
	},
});
const { warmModeCaches } = await jiti.import<typeof import("./warm-caches")>("./warm-caches.ts");
const { boundedReadCache, memoizedRead, overrideDataCacheForTests, MAX_CACHE_BYTES } =
	await jiti.import<typeof import("./read-cache")>("./read-cache.ts");

const run = <T>(store: unknown, fn: () => Promise<T>) => workAsyncStorage.run(store as never, fn);
const memo = (key: string, value: string) => memoizedRead(key, 60_000, async () => value);

// The warm reaches into a Next internal; this fails first if a Next upgrade moves or renames it.
test("Next still exports workAsyncStorage.getStore from the internal module the warm route uses", () => {
	assert.equal(typeof workAsyncStorage.getStore, "function");
	assert.equal(typeof workAsyncStorage.run, "function");
});

test("warming awaits the scheduled refills and drops the mode's memos before the reads and after the refills", async () => {
	const keys = ["read-model:regular:market", "price-rows:regular", "offers:regular", "catalog-version:regular"];
	for (const key of keys) await memo(key, "old");
	await memo("read-model:pve:market", "old");
	await memo("catalog:regular:7:items", "old");

	const seenByRead: string[] = [];
	let refillFinished = false;
	const store = { pendingRevalidates: {} as Record<string, Promise<unknown>> };
	const result = await run(store, () =>
		warmModeCaches("regular", [
			[
				"market",
				async () => {
					// Evicted before the read: a read through the memo runs its loader instead of hitting "old".
					for (const key of keys) seenByRead.push(await memo(key, "reloaded-by-warm"));
					store.pendingRevalidates.market = new Promise<void>((resolve) =>
						setTimeout(() => {
							refillFinished = true;
							resolve();
						}, 30),
					);
				},
			],
			["broken", async () => Promise.reject(new Error("db down"))],
		]),
	);

	assert.deepEqual(
		seenByRead,
		keys.map(() => "reloaded-by-warm"),
		"memos were already evicted when the reads started",
	);
	assert.equal(refillFinished, true, "the pending refill was awaited");
	assert.equal(result.refills, 1);
	assert.equal(result.waited, true);
	assert.deepEqual(result.failed, ["broken"]);
	for (const key of keys) assert.equal(await memo(key, "after"), "after", `${key} evicted after the refills`);
	assert.equal(await memo("read-model:pve:market", "after"), "old", "another mode is untouched");
	assert.equal(await memo("catalog:regular:7:items", "after"), "old", "versioned entries are untouched");
});

test("an entry that outgrows the cache is reported in the warm result", async (t) => {
	const entries = new Map<string, unknown>();
	overrideDataCacheForTests(((read: () => Promise<unknown>, keys: string[]) => async () => {
		entries.set(keys.join(":"), await read());
		return entries.get(keys.join(":"));
	}) as unknown as typeof import("next/cache").unstable_cache);
	const warn = mock.method(console, "warn", () => undefined);
	t.after(() => {
		overrideDataCacheForTests();
		warn.mock.restore();
	});

	const result = await run({ pendingRevalidates: {} }, () =>
		warmModeCaches("kord" as never, [
			[
				"big",
				() => boundedReadCache(["price-rows", "1", "kord"], async () => ({ payload: "x".repeat(MAX_CACHE_BYTES) })),
			],
			[
				"other-mode",
				() => boundedReadCache(["price-rows", "1", "pve"], async () => ({ payload: "x".repeat(MAX_CACHE_BYTES) })),
			],
		]),
	);
	assert.equal(result.oversized.length, 1);
	assert.equal(result.oversized[0].key, "price-rows:1:kord");
	assert.ok(result.oversized[0].bytes > result.oversized[0].limit);
});

test("a missing work store is logged loudly and the warm still returns", async (t) => {
	const error = mock.method(console, "error", () => undefined);
	t.after(() => error.mock.restore());
	const result = await warmModeCaches("regular", [["noop", async () => undefined]]);
	assert.equal(result.waited, false);
	assert.equal(result.refills, 0);
	assert.ok(error.mock.calls.some((call) => String(call.arguments[0]).includes("work-store-missing")));
});

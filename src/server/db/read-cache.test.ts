import assert from "node:assert/strict";
import test, { mock } from "node:test";
import {
	boundedReadCache,
	cacheSizeReportsSince,
	CACHE_SIZE_WARN_RATIO,
	canonicalIds,
	ENTITY_BATCH_SIZE,
	evictMemoizedReads,
	mapBatches,
	MAX_CACHE_BYTES,
	memoizedRead,
} from "./read-cache";

function memoryCache() {
	const entries = new Map<string, unknown>();
	const durations: Array<number | false | undefined> = [];
	const cache = ((read, keys, options) => async () => {
		const key = JSON.stringify(keys);
		durations.push(options?.revalidate);
		if (entries.has(key)) return entries.get(key);
		const value = await read();
		entries.set(key, value);
		return value;
	}) as typeof import("next/cache").unstable_cache;
	return { entries, durations, cache };
}

test("canonical batches bound concurrency and preserve result order", async () => {
	assert.deepEqual(canonicalIds(["b", "a", "b"]), ["a", "b"]);
	const ids = Array.from({ length: ENTITY_BATCH_SIZE * 5 + 1 }, (_, index) => String(index));
	let active = 0;
	let peak = 0;
	const results = await mapBatches(ids, async (batch) => {
		active++;
		peak = Math.max(peak, active);
		assert.ok(batch.length <= ENTITY_BATCH_SIZE);
		await new Promise((resolve) => setImmediate(resolve));
		active--;
		return batch;
	});
	assert.equal(peak, 3);
	assert.deepEqual(results.flat(), ids);
	assert.deepEqual(await mapBatches([], async (batch) => batch), [[]]);
	await assert.rejects(
		mapBatches(ids, async () => {
			throw new Error("database offline");
		}),
		/database offline/,
	);
});

test("cache keys isolate mode, release and canonical IDs and honor price lifetime", async () => {
	const { cache, entries, durations } = memoryCache();
	let reads = 0;
	const read = () => Promise.resolve(++reads);
	const key = (mode: string, release: string, ids: string[]) => [
		"entities",
		mode,
		release,
		"item",
		"items",
		JSON.stringify(canonicalIds(ids)),
	];
	assert.equal(await boundedReadCache(key("regular", "r1", ["b", "a"]), read, false, cache), 1);
	assert.equal(await boundedReadCache(key("regular", "r1", ["a", "b", "a"]), read, false, cache), 1);
	await boundedReadCache(key("pve", "r1", ["a", "b"]), read, false, cache);
	await boundedReadCache(key("regular", "r2", ["a", "b"]), read, false, cache);
	await boundedReadCache(["mutable-prices", "regular", "r1", "[]"], read, 300, cache);
	assert.equal(entries.size, 4);
	assert.equal(durations.at(-1), 300);
});

test("oversized UTF-8 results are delivered intact and stored only as a marker; failures remain retryable", async () => {
	const { cache, entries } = memoryCache();
	const value = { payload: "界".repeat(MAX_CACHE_BYTES) };
	let reads = 0;
	const read = async () => {
		reads++;
		return value;
	};
	const warn = mock.method(console, "warn", () => undefined);
	try {
		assert.equal(await boundedReadCache(["large", "regular"], read, false, cache), value);
		// The marker is stored (never the value), so readers go to the source instead of an old entry.
		assert.equal(entries.size, 1);
		assert.equal(await boundedReadCache(["large", "regular"], read, false, cache), value);
		assert.equal(reads, 2);
		const events = warn.mock.calls.map((call) => String(call.arguments[0]));
		assert.ok(events.some((line) => line.includes("cache-entry-oversized") && line.includes("large:regular")));
		assert.ok(cacheSizeReportsSince(0, "regular").some((report) => report.key === "large:regular" && report.oversized));
	} finally {
		warn.mock.restore();
	}
	entries.clear();
	await assert.rejects(
		boundedReadCache(
			["failed"],
			async () => {
				throw new Error("bad JSON");
			},
			false,
			cache,
		),
		/bad JSON/,
	);
	assert.equal(entries.size, 0);
	assert.deepEqual(
		await boundedReadCache(["empty-ready-release"], async () => ({ data: [], updatedAt: 1 }), false, cache),
		{ data: [], updatedAt: 1 },
	);
	assert.equal(entries.size, 1);
});

test("a refill that outgrows the limit replaces a stale entry instead of leaving it served", async () => {
	// A throwing callback would keep the previous entry; the marker overwrites it and readers read the source.
	const entries = new Map<string, unknown>();
	const cache = ((read, keys) => async () => {
		const key = JSON.stringify(keys);
		entries.set(key, await read()); // a stale-while-revalidate refill: the callback's result replaces the entry
		return entries.get(key);
	}) as typeof import("next/cache").unstable_cache;
	const warn = mock.method(console, "warn", () => undefined);
	try {
		const small = { n: 1 };
		assert.deepEqual(await boundedReadCache(["grows", "pve"], async () => small, false, cache), small);
		const big = { payload: "x".repeat(MAX_CACHE_BYTES) };
		assert.equal(await boundedReadCache(["grows", "pve"], async () => big, false, cache), big);
		assert.ok(Object.values([...entries.values()][0] as object).every((value) => typeof value === "number"));
		assert.notDeepEqual([...entries.values()][0], small);
	} finally {
		warn.mock.restore();
	}
});

test("entries above the margin are reported before they hit the limit", async () => {
	const { cache } = memoryCache();
	const warn = mock.method(console, "warn", () => undefined);
	try {
		const filler = Math.ceil(MAX_CACHE_BYTES * (CACHE_SIZE_WARN_RATIO + 0.05));
		await boundedReadCache(["near", "kord"], async () => ({ payload: "x".repeat(filler) }), false, cache);
		await boundedReadCache(["small", "kord"], async () => ({ payload: "x" }), false, cache);
		const lines = warn.mock.calls.map((call) => String(call.arguments[0]));
		assert.equal(lines.filter((line) => line.includes("cache-entry-near-limit")).length, 1);
		assert.ok(lines.some((line) => line.includes("near:kord")));
	} finally {
		warn.mock.restore();
	}
});

test("compressed entries round-trip and memoized reads never keep rejections", async () => {
	const { cache, entries } = memoryCache();
	const value = { items: { a: { id: "a", name: "界" } }, updatedAt: 1 };
	assert.deepEqual(await boundedReadCache(["domain"], async () => value, false, { compress: true, cache }), value);
	assert.equal(typeof (entries.values().next().value as { gz?: unknown }).gz, "string");
	assert.deepEqual(await boundedReadCache(["domain"], async () => ({}), false, { compress: true, cache }), value);

	let reads = 0;
	const stale = () =>
		memoizedRead("memo-test", 60_000, async () => {
			reads++;
			if (reads === 1) throw new Error("catalog version changed");
			return reads;
		});
	await assert.rejects(stale(), /catalog version changed/);
	assert.equal(await stale(), 2);
	assert.equal(await stale(), 2);
	evictMemoizedReads((key) => key === "memo-test");
	assert.equal(await stale(), 3);
});

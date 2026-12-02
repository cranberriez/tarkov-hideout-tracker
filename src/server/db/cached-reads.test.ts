import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test, { mock } from "node:test";
import { gzipSync } from "node:zlib";
import { createJiti } from "jiti";

const require = createRequire(import.meta.url);
const jiti = createJiti(import.meta.url, {
	alias: {
		"@": path.join(process.cwd(), "src"),
		"server-only": path.join(path.dirname(require.resolve("server-only")), "empty.js"),
	},
});
const { overrideDataCacheForTests, evictMemoizedReads } =
	await jiti.import<typeof import("./read-cache")>("./read-cache.ts");
const { getCurrentPriceData } = await jiti.import<typeof import("./price-data")>("./price-data.ts");
const { getMarketPageData } = await jiti.import<typeof import("./market-page")>("./market-page.ts");

const HOUR = 60 * 60 * 1000;

/** A data cache that always holds `stored` for a key (as after a fill) and never calls the read. */
function seededCache(stored: Record<string, unknown>) {
	return ((_read: unknown, keys: string[]) => async () => {
		const entry = stored[keys.join(":")];
		assert.ok(entry, `unexpected cache key ${keys.join(":")}`);
		return entry;
	}) as unknown as typeof import("next/cache").unstable_cache;
}

const gz = (value: unknown) => ({ gz: gzipSync(JSON.stringify(value)).toString("base64") });

test("the cached price path derives staleness from the clock on every request", async (t) => {
	const base = 1_800_000_000_000;
	const point = (hoursAfter: number) => ({
		timestamp: base + hoursAfter * HOUR,
		price: 1000,
		priceMin: 1000,
		offerCount: 5,
	});
	const rows = {
		item: {
			base: {
				avg24hPrice: 900,
				high24hPrice: null,
				low24hPrice: null,
				lastLowPrice: null,
				lastOfferCount: 5,
				changeLast48hPercent: null,
				updatedAt: null,
				sellFor: [],
				fleaStability: "reference",
			},
			points: [point(0), point(1), point(2.5), point(3)],
			latestPrice: 1000,
			latestPriceMin: 1000,
			latestOfferCount: 5,
			latestPointAt: base + 3 * HOUR,
		},
	};
	overrideDataCacheForTests(seededCache({ "postgres-read-v1:gz:price-rows:1:regular": gz(rows) }));
	const now = mock.method(Date, "now", () => base + 4 * HOUR);
	t.after(() => {
		now.mock.restore();
		overrideDataCacheForTests();
		evictMemoizedReads(() => true);
	});

	const fresh = await getCurrentPriceData("regular", ["item"]);
	assert.equal(fresh.data.item.fleaStability, "stable");
	assert.deepEqual(fresh.data.item.fleaPriceReasons, []);

	// The same stored entry, 80 hours later: the sample is past the 72 h cutoff, so it is no longer stable.
	now.mock.mockImplementation(() => base + 83 * HOUR);
	evictMemoizedReads((key) => key.startsWith("price-rows:"));
	const stale = await getCurrentPriceData("regular", ["item"]);
	assert.equal(stale.data.item.fleaStability, "unstable");
	assert.ok(stale.data.item.fleaPriceReasons?.includes("stale"));
});

test("the market sparkline's 36 h cutoff is applied per request to the cached points", async (t) => {
	const base = 1_800_000_000_000;
	const stored = {
		mode: "regular",
		latestRun: null,
		invalidCount: 0,
		items: [
			{
				item: { id: "item", name: "Item" },
				points: [
					[base, 100],
					[base + HOUR, 110],
				],
			},
		],
	};
	overrideDataCacheForTests(seededCache({ "postgres-read-v1:gz:read-model:1:market:regular": gz(stored) }));
	const now = mock.method(Date, "now", () => base + 2 * HOUR);
	t.after(() => {
		now.mock.restore();
		overrideDataCacheForTests();
		evictMemoizedReads(() => true);
	});

	const fresh = await getMarketPageData("regular");
	assert.deepEqual(fresh.items[0].sparkline, { from: base, to: base + HOUR, prices: [100, 110] });

	now.mock.mockImplementation(() => base + 40 * HOUR);
	evictMemoizedReads((key) => key.startsWith("read-model:regular:"));
	const stalled = await getMarketPageData("regular");
	assert.equal(stalled.items[0].sparkline, null);
	assert.equal(stalled.items[0].id, "item", "the rest of the cached row is unchanged");
});

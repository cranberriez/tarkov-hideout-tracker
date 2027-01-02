import { compare, prune, releases } from "./releases";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemble } from "./model";
import type { Catalog, Market } from "./source";

function fixture() {
	const catalog = {
		mode: "regular",
		version: "5",
		items: [{ id: "bolt" }],
		stations: [{ id: "station", levels: [{ itemRequirements: [{ id: "stable-id", itemId: "bolt" }] }] }],
		quests: [{ id: "quest", objectives: [] }],
		traders: [{ id: "trader" }],
		crafts: [
			{
				id: "craft",
				productItemId: "bolt",
				requiredItems: [],
				requiredQuestItems: [{ itemId: "quest-only", count: 1 }],
			},
		],
		barters: [{ id: "barter", offeredItemId: "bolt", requiredItems: [] }],
	} as unknown as Catalog;
	const market = {
		mode: "regular",
		version: "5",
		fleaEnabled: true,
		prices: { bolt: { price: 100 } },
		offers: { bolt: [{ traderId: "trader" }] },
		analytics: [{ id: "bolt" }],
	} as unknown as Market;
	return { catalog, market };
}

test("market data can be replaced without duplicating or modifying item records", () => {
	const { catalog, market } = fixture();
	const a = assemble(catalog, market);
	const b = assemble(catalog, { ...market, prices: { bolt: { price: 200 } } });
	assert.equal(a.market.prices.bolt.price, 100);
	assert.equal(b.market.prices.bolt.price, 200);
	assert.equal(a.items, b.items);
	assert.equal(b.stations[0].levels[0].itemRequirements[0].id, "stable-id");
	assert.deepEqual(b.missing.questOnlyInputs, ["quest-only"]);
	assert.equal(b.crafts[0].requiredQuestItems[0].itemId, "quest-only");
});

test("reject mixing modes, versions, unknown IDs and incomplete domains", () => {
	const { catalog, market } = fixture();
	assert.throws(() => assemble(catalog, { ...market, mode: "pve" }), /mode mismatch/);
	assert.throws(() => assemble(catalog, { ...market, version: "4" }), /version mismatch/);
	assert.throws(() => assemble(catalog, { ...market, prices: { other: {} } }), /Unknown market item IDs/);
	assert.throws(() => assemble(catalog, { ...market, prices: {} }), /empty prices/);
	assert.throws(() => assemble({ ...catalog, barters: [] }, market), /Empty barters/);
	assert.throws(() => assemble({ ...catalog, items: [...catalog.items, ...catalog.items] }, market), /duplicate items/);
	catalog.crafts[0].requiredItems.push({ itemId: "quest-only", count: 1 });
	assert.throws(() => assemble(catalog, market), /unresolved recipes item IDs: quest-only/);
});

test("exclude historical flea analytics in trader-only mode", () => {
	const { catalog, market } = fixture();
	assert.throws(() => assemble(catalog, { ...market, analytics: [] }), /empty market analytics/);
	assert.throws(() => assemble(catalog, { ...market, fleaEnabled: false }), /Unexpected analytics/);
	assert.deepEqual(assemble(catalog, { ...market, fleaEnabled: false, analytics: [] }).market.analytics, []);
});

test("compare stable IDs and report market-only changes independently", () => {
	const { catalog, market } = fixture();
	const a = assemble(catalog, market);
	const b = assemble(
		{ ...catalog, quests: [{ ...catalog.quests[0], name: "Changed" }] },
		{ ...market, prices: { bolt: { price: 200 } } },
	);
	const diff = compare(a, b);
	assert.equal(diff.marketChanged, true);
	assert.deepEqual(diff.changes.quests.updated, ["quest"]);
	assert.deepEqual(diff.changes.items.updated, []);
});
test("keep two releases and leave unrelated files and unmarked releases alone", async (t) => {
	const root = await mkdtemp(join(tmpdir(), "catalog-retention-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for (const day of [1, 2, 3, 4]) {
		const release = "2027-01-0" + day + "T00-00-00-000Z";
		const dir = join(root, release);
		await mkdir(dir);
		for (const name of ["summary.md", "report.json", "regular.json", "pve.json", "pvp-season.json"])
			await writeFile(join(dir, name), "{}");
		if (day !== 1)
			await writeFile(join(dir, "changes.json"), JSON.stringify({ generator: "tarkov-catalog-v1", release }));
	}
	const before = await releases(root);
	await prune(root);
	assert.deepEqual(await releases(root), [before[0], before[2], before[3]]);
});

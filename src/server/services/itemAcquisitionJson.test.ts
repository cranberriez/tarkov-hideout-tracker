import assert from "node:assert/strict";
import test from "node:test";
import type { BarterRecord, CraftRecord } from "@/types/recipes";
import { buildItemAcquisitionTree } from "../../lib/price-calculation/acquisition-tree";
import { getBarterIndex } from "./itemAcquisitionJson";

test("seasonal barters with a zero input are skipped whole and return on the next valid fetch", async (context) => {
	const offer = { trader: "t", offeredItem: { item: "A", count: 1 } };
	const valid = { ...offer, id: "valid", requiredItems: [{ item: "B", count: 2 }] };
	const affected = { ...offer, id: "affected", requiredItems: [...valid.requiredItems, { item: "C", count: 0 }] };
	const data = [valid, affected];
	context.mock.method(globalThis, "fetch", async () => Response.json({ data }));
	const warn = context.mock.method(console, "warn", () => {});
	const read = async (mode: "regular" | "pve" | "pvp-season") =>
		(await getBarterIndex(mode)).data.bartersByItemId.A.map((record) => record.id);

	assert.deepEqual(await read("pvp-season"), ["valid"]);
	assert.match(String(warn.mock.calls[0].arguments[0]), /1 pvp-season.*affected/);
	for (const mode of ["regular", "pve"] as const) {
		assert.deepEqual(await read(mode), ["valid", "affected"]);
	}
	affected.requiredItems[1].count = 3;
	assert.deepEqual(await read("pvp-season"), ["valid", "affected"]);
	assert.equal(warn.mock.callCount(), 1);

	affected.requiredItems[1].count = 0;
	data.shift();
	await assert.rejects(read("pvp-season"), /barter mapping produced no records/);
});

test("buildItemAcquisitionTree returns only the reachable cycle-safe subgraph", () => {
	const barter: BarterRecord = {
		id: "barter-a",
		offeredItemId: "A",
		offeredCount: 1,
		traderId: "t",
		minTraderLevel: 1,
		requiredItems: [{ itemId: "B", count: 1 }],
	};
	const craft: CraftRecord = {
		id: "craft-b",
		productItemId: "B",
		productCount: 1,
		stationId: "s",
		level: 1,
		duration: 1,
		requiredItems: [{ itemId: "A", count: 1 }],
		requiredQuestItems: [],
		gameEditions: [],
	};
	const unrelated: CraftRecord = {
		...craft,
		id: "craft-z",
		productItemId: "Z",
		requiredItems: [],
	};

	const tree = buildItemAcquisitionTree("A", { A: [barter] }, { B: [craft], Z: [unrelated] });

	assert.deepEqual(tree.itemIds.sort(), ["A", "B"]);
	assert.deepEqual(
		tree.barters.map((entry) => entry.id),
		["barter-a"],
	);
	assert.deepEqual(
		tree.crafts.map((entry) => entry.id),
		["craft-b"],
	);
	assert.equal(tree.truncated, false);
});

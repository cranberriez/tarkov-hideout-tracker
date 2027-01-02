import assert from "node:assert/strict";
import test from "node:test";
import type { Snapshot } from "../../../catalog-generator/src/model";
import { FUEL_TANK_ITEM_IDS, GENERATOR_STATION_ID } from "../cfg/hideout-power";
import { hideout, profit, recipes } from "./hideout";
import type { LocalCatalog } from "./local";
import { stationGraph } from "./station-graph";

test("station projections keep dependencies across stations and stop cycles without including unrelated recipes", async () => {
	const craft = (id: string, stationId: string, productItemId: string, itemId: string) => ({
		id,
		stationId,
		productItemId,
		requiredItems: [{ itemId, count: 1 }],
		requiredQuestItems: [],
	});
	const snapshot = {
		updatedAt: { crafts: 10, barters: 11 },
		crafts: [
			craft("root", "bench", "result", "input"),
			craft("nested", "other", "tool", "input"),
			craft("unrelated", "other", "result", "scrap"),
		],
		barters: [
			{ id: "cycle", offeredItemId: "input", traderId: "trader", requiredItems: [{ itemId: "tool", count: 1 }] },
			{ id: "fuel", offeredItemId: FUEL_TANK_ITEM_IDS[0], traderId: "trader", requiredItems: [] },
		],
	} as unknown as Snapshot;
	const catalog = {
		mode: "pve",
		repo: {
			recipes: {
				getForStation: async (mode: string, station: string, extra: string[]) => {
					assert.equal(mode, "pve");
					return stationGraph(snapshot, station, extra);
				},
				getCrafts: async () => ({ data: snapshot.crafts, updatedAt: 10 }),
				getBarters: async () => ({ data: snapshot.barters, updatedAt: 11 }),
			},
			hideout: {
				getStations: async () => ({
					data: ["bench", "other"].map((id) => ({
						id,
						levels: [{ itemRequirements: [{ itemId: id + "-part" }] }],
					})),
					updatedAt: 2,
				}),
			},
			traders: { getByIds: async () => ({ data: {}, updatedAt: 1 }), getAll: async () => ({ data: [], updatedAt: 1 }) },
			items: { getByIds: async () => ({ data: {}, updatedAt: 3 }) },
		},
	} as unknown as LocalCatalog;
	const detail = await hideout(catalog, "bench");
	assert.equal(detail.stations?.length, 2);
	assert.deepEqual(detail.unresolvedItemIds, ["bench-part"]);
	const graph = await recipes(catalog, "bench");
	assert.deepEqual(
		graph.crafts.map((c) => c.id),
		["nested", "root"],
	);
	assert.deepEqual(
		graph.barters.map((b) => b.id),
		["cycle"],
	);
	assert.equal(graph.freshness.bartersUpdatedAt, 11);
	assert.equal(graph.errors.prices, null);
	assert.deepEqual((await recipes(catalog, GENERATOR_STATION_ID)).itemIds, [...FUEL_TANK_ITEM_IDS].sort());
	assert.deepEqual((await recipes(catalog, "empty")).itemIds, []);
	assert.equal((await profit(catalog)).crafts.length, 3);
});

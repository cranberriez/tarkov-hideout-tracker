import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPlayerProfile } from "../../lib/stores/useUserStore";
import type { UploaderSummaryData } from "../../types/uploader";
import { sampleInventory } from "./sample-inventory";

const items = Array.from({ length: 100 }, (_, i) => ({
	id: String(i),
	name: "Item " + i,
	normalizedName: "item-" + i,
}));
const profile = createDefaultPlayerProfile();
const kappa = { questId: "collector", completed: {}, ignored: false };
const data: UploaderSummaryData = {
	quests: [],
	stations: [
		{
			id: "station",
			name: "Station",
			normalizedName: "station",
			levels: [
				{
					id: "level",
					level: 1,
					constructionTime: 0,
					stationLevelRequirements: [],
					skillRequirements: [],
					traderRequirements: [],
					itemRequirements: items
						.slice(0, 40)
						.map(({ id }) => ({ id, itemId: id, count: 1, isFir: true, isTool: false })),
				},
			],
		},
	],
};

test("samples 30 needed FiR items and 20 unrelated items without duplicates", () => {
	const batch = sampleInventory(items, data, profile, {}, kappa, () => 0.8);
	assert.equal(new Set(batch.map((row) => row.itemId)).size, 50);
	assert.equal(batch.filter((row) => row.required && row.fir && Number(row.itemId) < 40).length, 30);
	assert.equal(batch.filter((row) => !row.required && !row.fir && Number(row.itemId) >= 40).length, 20);
});

test("credits existing FiR progress and fills a shortfall with random loot", () => {
	const owned = Object.fromEntries(items.slice(0, 39).map((item) => [item.id, { have: 0, haveFir: 1 }]));
	const batch = sampleInventory(items, data, profile, owned, kappa, () => 0);
	assert.deepEqual(
		batch.filter((row) => row.required).map((row) => row.itemId),
		["39"],
	);
	assert.equal(batch.length, 50);
	assert.equal(owned["0"].haveFir, 1);
});

test("excludes quest-only items and currency even with a tiny catalog", () => {
	const loot = [{ ...items[0], questOnly: true }, { ...items[1], normalizedName: "roubles" }, items[99]];
	assert.deepEqual(
		sampleInventory(loot, data, profile, {}, kappa, () => 0).map((row) => row.itemId),
		["99"],
	);
});

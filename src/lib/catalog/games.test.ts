import assert from "node:assert/strict";
import test from "node:test";
import type { Snapshot } from "../../../catalog-generator/src/model";
import { TRADER_ALIBI_TRADER_IDS } from "../games/trader-alibi";
import { higherLower, traderAlibi } from "./games";

const traderId = TRADER_ALIBI_TRADER_IDS[0];
const fixture = {
	mode: "regular",
	items: [
		{ id: "part", name: "Part", onFleaMarket: true },
		{ id: "preset", name: "Preset", itemTypes: ["preset"], presetContents: [{ itemId: "part", count: 2 }] },
	],
	market: {
		fleaEnabled: true,
		analytics: [{ id: "part", confidence: "medium", median7d: 6400 }],
		offers: {
			part: [
				{ traderId, currency: "EUR", priceRUB: 2000 },
				{ traderId, currency: "RUB", priceRUB: 4000 },
			],
		},
	},
	quests: [false, true].map((removed) => ({
		removed,
		trader: { id: traderId },
		objectives: [{ type: "visit", description: "Visit Prapor" }],
	})),
	barters: [
		{ traderId: "other", offeredItemId: "part", offeredCount: 1, requiredItems: [{ itemId: "preset", count: 1 }] },
	],
} as unknown as Snapshot;

test("confident flea medians and preset costs use one mode's prices", () => {
	const values = (s: Snapshot) => higherLower(s).items.map((i) => [i.source, i.value]);
	assert.deepEqual(values(fixture), [
		["flea", 6000],
		["parts", 13000],
	]);
	const low = structuredClone(fixture);
	low.market.analytics[0].confidence = "low";
	assert.deepEqual(values(low), [
		["trader", 4000],
		["parts", 8000],
	]);
	const seasonal = structuredClone(fixture);
	seasonal.mode = "pvp-season";
	seasonal.market.fleaEnabled = false;
	assert.deepEqual(values(seasonal), [
		["trader", 2000],
		["parts", 4000],
	]);
});
test("clues omit removed quests and excluded traders and mask trader names", () => {
	const result = traderAlibi(fixture);
	assert.deepEqual(
		result.objectives.map((row) => row.text),
		["Visit a trader"],
	);
	assert.equal(result.barters.length, 0);
	assert.equal(result.offers.length, 2);
});

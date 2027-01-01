import assert from "node:assert/strict";
import test from "node:test";
import { getQuestPreviewItems, getQuestWorkspaceIndex } from "./getQuestWorkspaceIndex";
import { DatabaseTransientReadError } from "../db/errors";
import type { TarkovDataRepository } from "../repositories/tarkov-data/types";
import type { FullQuest } from "../../types/quests";
import { eligibleQuestStock, questItemNeeds, questItemPreview } from "../../lib/quests/quest-summary";

test("exact needs pair finds with hand-ins and only count eligible inventory", () => {
	const find = {
		id: "find",
		type: "findItem" as const,
		description: "Battery",
		count: 3,
		optional: false,
		foundInRaid: true,
		itemIds: ["battery"],
	};
	const needs = questItemNeeds([
		find,
		{ ...find, type: "giveItem" },
		{ ...find, type: "plantItem", count: 2, foundInRaid: false },
		{ ...find, optional: true },
		{ ...find, itemIds: ["a", "b"] },
		{ ...find, isPartial: true },
	]);
	assert.deepEqual(needs, [{ itemId: "battery", count: 5, firCount: 3 }]);
	const stock = { have: 8, haveFir: 1 };
	const need = needs![0];
	assert.equal(eligibleQuestStock(need, stock), 3);
	assert.equal(eligibleQuestStock({ ...need, firCount: 5 }, stock), 1);
	assert.equal(eligibleQuestStock({ ...need, firCount: 0 }, stock), 9);
	assert.equal(eligibleQuestStock(need), 0);
});

test("item previews keep alternatives together and skip optional and duplicate hand-ins", () => {
	const find = {
		id: "find",
		type: "findItem" as const,
		description: "Find the item in raid: A or B",
		count: 3,
		optional: false,
		foundInRaid: true,
		itemIds: ["a", "b"],
	};
	assert.equal(
		questItemPreview([
			find,
			{ ...find, type: "giveItem", description: "Hand over the items" },
			{ ...find, type: "giveItem", description: "Hand over the found in raid item: A or B" },
			{ ...find, optional: true, description: "Find the item in raid: C" },
			{ ...find, count: 2, type: "giveItem", foundInRaid: false, description: "Hand over the item: Key" },
		]),
		"3× A or B (FIR) · 2× Key",
	);
	assert.equal(questItemPreview([{ ...find, description: "Locate the missing documents" }]), undefined);
});

test("workspace index uses metadata source without item, price or full quest reads", async () => {
	const source: FullQuest = {
		id: "quest",
		name: "Quest",
		normalizedName: "quest",
		experience: 1,
		trader: { id: "trader", name: "Trader", normalizedName: "trader" },
		taskRequirements: [],
		traderRequirements: [],
		otherRequirements: [],
		finishItemRewards: [{ itemId: "never-read", count: 1 }],
		objectives: [
			{
				id: "obj",
				type: "visit",
				description: "Find this location",
				optional: false,
				maps: [{ id: "map", name: "Map", normalizedName: "map" }],
				locations: [
					{
						map: { id: "map", name: "Map", normalizedName: "map" },
						position: { x: 1, y: 2, z: 3 },
						outline: [],
						source: "zone",
					},
				],
				requiredKeyIds: [["key"]],
			},
		],
	};
	const forbidden = async (): Promise<never> => {
		throw new Error("Unexpected broad read");
	};
	for (const mode of ["regular", "pve", "pvp-season"] as const) {
		const repo: TarkovDataRepository = {
			quests: {
				getAll: forbidden,
				getByIds: forbidden,
				getIndexSource: async (requestedMode) => {
					assert.equal(requestedMode, mode);
					return { data: [source], updatedAt: 1 };
				},
			},
			items: { getByIds: forbidden },
			hideout: { getStations: forbidden },
			traders: { getAll: forbidden, getByIds: forbidden },
			recipes: { getBarters: forbidden, getCrafts: forbidden },
			prices: { getCurrent: forbidden, getHistory: forbidden },
		};
		const data = await getQuestWorkspaceIndex(mode, repo);
		assert.equal(data.error, null);
		const summary = data.quests![0];
		assert.equal("objectives" in summary, false);
		assert.equal("finishItemRewards" in summary, false);
		assert.equal("items" in data, false);
		assert.equal(summary.objectiveSearchText, "Find this location");
		assert.deepEqual(summary.raidObjectives?.[0]?.maps, ["map"]);
		assert.equal(summary.raidObjectives?.[0]?.id, "obj");
		assert.equal(summary.objectiveCount, 1);
		assert.equal(summary.hasMappedLocation, true);
		assert.equal("locations" in summary, false);
		assert.equal(summary.traderId, "trader");
		assert.equal("trader" in summary, false);
		assert.deepEqual(summary.keyedObjectiveTypes, ["visit"]);
		const itemNeeds = ["a", "missing"].map((itemId) => ({ itemId, count: 2, firCount: 1 }));
		const index = {
			...data,
			quests: [
				{ ...summary, itemNeeds },
				{ ...summary, itemNeeds },
			],
		};
		repo.items.getByIds = async (requested, ids, options) => {
			assert.equal(requested, mode);
			assert.deepEqual(ids, ["a", "missing"]);
			assert.equal(options?.includeOffers, false);
			return { data: { a: { id: "a", name: "Battery", normalizedName: "battery", shortName: "Bat" } }, updatedAt: 1 };
		};
		const preview = await getQuestPreviewItems(mode, repo, index);
		assert.equal(preview.items.a.shortName, "Bat");
		assert.deepEqual(preview.unresolvedItemIds, ["missing"]);
		assert.ok(preview.error);
		repo.quests.getIndexSource = async () => {
			throw new DatabaseTransientReadError("Catalog changed");
		};
		const stale = await getQuestWorkspaceIndex(mode, repo);
		assert.equal(stale.quests, null);
		assert.equal(stale.retryable, true);
		assert.equal((await getQuestPreviewItems(mode, repo, stale)).retryable, true);
	}
});

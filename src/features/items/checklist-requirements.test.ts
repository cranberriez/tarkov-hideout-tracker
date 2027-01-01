import assert from "node:assert/strict";
import test from "node:test";
import { buildQuestItemIndex, deriveQuestItemStates } from "../../lib/quests/quest-item-index";
import type { PoolingOptions } from "../../lib/utils/item-pooling";
import type { UploaderQuest } from "../../types/uploader";
import { checklistRequirements, ownedForQuestGroup } from "./checklist-requirements";

test("group counts include eligible inventory outside the preview and respect FiR", () => {
	const group = { itemIds: ["a", "b"], additionalItemIds: ["c", "a"], isFirRequired: true };
	const counts = { a: { have: 3, haveFir: 1 }, c: { have: 1, haveFir: 2 }, other: { have: 8, haveFir: 5 } };
	assert.equal(ownedForQuestGroup(group, counts), 3);
	assert.equal(ownedForQuestGroup({ ...group, isFirRequired: false }, counts), 7);
	assert.equal(ownedForQuestGroup(group, {}), 0);
});

const hideout: PoolingOptions = {
	stations: [
		{
			id: "bench",
			name: "Workbench",
			normalizedName: "workbench",
			levels: [1, 2, 3, 4].map((level) => ({
				id: String(level),
				level,
				constructionTime: 0,
				stationLevelRequirements: [],
				traderRequirements: [],
				skillRequirements: [],
				itemRequirements: [{ id: "req-" + level, itemId: "bolt", count: level, isFir: false, isTool: false }],
			})),
		},
	],
	stationLevels: {},
	hiddenStations: {},
	completedRequirements: {},
	showHidden: false,
	viewMode: "all",
};
const quest: UploaderQuest = {
	id: "task",
	name: "Delivery",
	normalizedName: "delivery",
	minPlayerLevel: 1,
	trader: { id: "t", name: "Trader", normalizedName: "trader" },
	taskRequirements: [],
	traderRequirements: [],
	otherRequirements: [],
	objectives: [["bolt"], ["bolt", "nut"]].map((itemIds, i) => ({
		id: String(i),
		type: "giveItem" as const,
		description: "Deliver",
		optional: false,
		count: 3,
		foundInRaid: true,
		itemIds,
	})),
};
function states(pinned = false) {
	return deriveQuestItemStates(buildQuestItemIndex([quest]), {
		completedQuests: {},
		ignoredQuests: {},
		pinnedQuests: { task: pinned },
		playerLevel: 10,
		prestigeLevel: 0,
		faction: "USEC",
		traderLoyaltyLevels: {},
		fenceReputation: 0,
		quests: [quest],
		visibilityMode: "allFuture",
	});
}
test("all upgrade levels and specific hand-ins survive an overlapping any-of group", () => {
	const uses = checklistRequirements(hideout, states(), "all", false);
	assert.deepEqual(
		uses.get("bolt")?.map((r) => [r.label, r.count, r.firCount]),
		[
			["Workbench Level 1", 1, 0],
			["Workbench Level 2", 2, 0],
			["Workbench Level 3", 3, 0],
			["Workbench Level 4", 4, 0],
			["Delivery", 3, 3],
		],
	);
	assert.equal(uses.has("nut"), false);
});
test("checklist explanations honor completed requirements, station goals, source and pinned overrides", () => {
	const options = {
		...hideout,
		stationLevels: { bench: 1 },
		goalCaps: { bench: 3 },
		completedRequirements: { "req-2": true },
	};
	assert.deepEqual(
		checklistRequirements(options, states(), "hideout", false)
			.get("bolt")
			?.map((r) => r.id),
		["req-3"],
	);
	assert.deepEqual(
		checklistRequirements(options, states(), "quest", false)
			.get("bolt")
			?.map((r) => r.id),
		["task"],
	);
	assert.equal(checklistRequirements(options, states(), "all", true).size, 0);
	assert.deepEqual(
		checklistRequirements(options, states(true), "hideout", true)
			.get("bolt")
			?.map((r) => r.id),
		["req-3", "task"],
	);
});

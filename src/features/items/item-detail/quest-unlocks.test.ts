import test from "node:test";
import assert from "node:assert/strict";
import type { QuestAvailabilityQuest, QuestAvailabilityProfile } from "@/lib/quests/quest-availability";
import { createQuestUnlockLookup } from "./quest-unlocks";

const trader = { id: "prapor", name: "Prapor", normalizedName: "prapor" };
const counter = "6a32651a811905ed0cac0973";
const previous: QuestAvailabilityQuest = {
	id: "previous",
	name: "Earlier quest",
	trader,
	traderRequirements: [{ id: "gate", trader, requirementType: "level", compareMethod: ">=", value: 3 }],
	taskRequirements: [],
	otherRequirements: [],
};
const next: QuestAvailabilityQuest = {
	...previous,
	id: "next",
	minPlayerLevel: 30,
	otherRequirements: [{ type: "globalVariable", variableId: counter, value: 4 }],
	taskRequirements: [{ task: { id: "previous", name: "Earlier quest" }, status: ["complete"] }],
};
const profile: QuestAvailabilityProfile = {
	playerLevel: 28,
	prestigeLevel: 0,
	faction: null,
	fenceReputation: 0,
	traderLoyaltyLevels: { prapor: 3 },
	completedQuests: { previous: true },
	extraTaskCounts: { [counter]: 2 },
};

test("item quest rows distinguish loyalty, level, tier progress and a named prerequisite", () => {
	const lookup = createQuestUnlockLookup([previous, next], profile);
	assert.deepEqual(
		lookup("next").map(({ label, met }) => [label, met]),
		[
			["LL3", true],
			["LVL 30", false],
			["3/4 LL3 quests done", false],
			["Complete Earlier quest", true],
		],
	);
	assert.deepEqual(lookup("missing"), []);
});

test("active prerequisites follow availability and missing quests cannot supply an active state", () => {
	const active = {
		...next,
		taskRequirements: [{ task: { id: "previous", name: "Earlier quest" }, status: ["active"] }],
	};
	const fresh = { ...profile, completedQuests: {}, extraTaskCounts: {} };
	assert.equal(createQuestUnlockLookup([previous, active], fresh)("next").at(-1)?.met, true);
	assert.equal(createQuestUnlockLookup([active], fresh)("next").at(-1)?.met, false);
	assert.equal(createQuestUnlockLookup([previous, next], fresh)("next").at(-1)?.met, false);
});

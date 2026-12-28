import assert from "node:assert/strict";
import test from "node:test";

import type { QuestAvailabilityQuest } from "./quest-availability";
import {
	buildCompletedTraderTierQuestCounts,
	compareTraderTierCompletionCount,
	countCompletedTraderTierQuests,
	getCompletedTraderTierQuestCount,
	getQuestTraderTabLoyaltyLevel,
	getTraderTierCompletionGate,
} from "./quest-trader-completion-gates";

function makeQuest(id: string, traderName = "Prapor", loyaltyLevel = 1): QuestAvailabilityQuest {
	const normalizedName = traderName.toLowerCase();
	return {
		id,
		factionName: "Any",
		minPlayerLevel: 1,
		taskRequirements: [],
		trader: { id: normalizedName, name: traderName, normalizedName },
		traderRequirements:
			loyaltyLevel === 1
				? []
				: [
						{
							id: `${id}-ll`,
							trader: { id: normalizedName, name: traderName, normalizedName },
							requirementType: "level",
							compareMethod: ">=",
							value: loyaltyLevel,
						},
					],
		otherRequirements: [],
	};
}

test("recognizes a mapped global variable as a trader-tier completion gate", () => {
	assert.deepEqual(
		getTraderTierCompletionGate({
			type: "globalVariable",
			variableId: "6a20540cf1b67a977cc5a088",
			compareMethod: ">=",
			value: 3,
		}),
		{
			variableId: "6a20540cf1b67a977cc5a088",
			trader: "Prapor",
			tier: 1,
			compareMethod: ">=",
			requiredCount: 3,
		},
	);
});

test("uses an issuing-trader task-count gate as the reviewed loyalty bracket", () => {
	const quest = makeQuest("mechanic-ll4-milestone", "Mechanic");
	quest.otherRequirements = [
		{
			type: "globalVariable",
			variableId: "6a3d1c0990e9ffe15463e961",
			compareMethod: ">=",
			value: 1,
		},
	];

	assert.equal(getQuestTraderTabLoyaltyLevel(quest), 4);
});

test("counts only completed quests from the counter's trader and tier", () => {
	const gate = getTraderTierCompletionGate({
		type: "globalVariable",
		variableId: "6a20540cf1b67a977cc5a088",
		compareMethod: ">=",
		value: 3,
	});
	assert.ok(gate);

	const completedCount = countCompletedTraderTierQuests(
		[
			makeQuest("p1"),
			makeQuest("p2"),
			makeQuest("p-ll2", "Prapor", 2),
			makeQuest("s1", "Skier"),
			makeQuest("p-incomplete"),
		],
		{
			p1: true,
			p2: true,
			"p-ll2": true,
			s1: true,
		},
		gate,
	);

	assert.equal(completedCount, 2);
	assert.equal(compareTraderTierCompletionCount(completedCount, gate), false);
	assert.equal(compareTraderTierCompletionCount(3, gate), true);
});

test("counts numeric trader-tab overrides and excludes essential quests", () => {
	const quests = [
		makeQuest("59674eb386f774539f14813a"), // Delivery From the Past: reviewed LL2
		makeQuest("597a171586f77405ba6887d3"), // Big Customer: essential
	];
	const completed = Object.fromEntries(quests.map((quest) => [quest.id, true]));

	assert.equal(countCompletedTraderTierQuests(quests, completed, { trader: "Prapor", tier: 2 }), 1);
	assert.equal(countCompletedTraderTierQuests(quests, completed, { trader: "Prapor", tier: 1 }), 0);
});

test("excludes removed quests from trader-tier completion counts", () => {
	const removedQuest = { ...makeQuest("removed"), removed: true };

	assert.equal(countCompletedTraderTierQuests([removedQuest], { removed: true }, { trader: "Prapor", tier: 1 }), 0);
});

test("leaves unknown global variables unclassified", () => {
	assert.equal(
		getTraderTierCompletionGate({
			type: "globalVariable",
			variableId: "unknown",
			compareMethod: ">=",
			value: 3,
		}),
		null,
	);
});

test("batch counts match standalone counts across traders, reviewed tiers, and exclusions", () => {
	const quests = [
		makeQuest("p1", " Prapor "),
		makeQuest("p2", "Prapor", 2),
		makeQuest("s1", "Skier"),
		makeQuest("59674eb386f774539f14813a"),
		makeQuest("597a171586f77405ba6887d3"),
		{ ...makeQuest("removed"), removed: true },
		makeQuest("incomplete"),
	];
	const completed = Object.fromEntries(quests.map((quest) => [quest.id, quest.id !== "incomplete"]));
	const counts = buildCompletedTraderTierQuestCounts(quests, completed);
	for (const trader of ["Prapor", "Skier", "Therapist"]) {
		for (const tier of [1, 2, 3, 4] as const) {
			assert.equal(
				getCompletedTraderTierQuestCount(counts, { trader, tier }),
				countCompletedTraderTierQuests(quests, completed, { trader, tier }),
			);
		}
	}
});

test("count snapshots remain scoped to their quest set and completed progress", () => {
	const quest = makeQuest("same-id");
	const pvp = buildCompletedTraderTierQuestCounts([quest], { "same-id": true });
	const pve = buildCompletedTraderTierQuestCounts([quest], {});
	const kord = buildCompletedTraderTierQuestCounts([{ ...quest, removed: true }], { "same-id": true });
	const counter = { trader: "Prapor", tier: 1 } as const;
	assert.equal(getCompletedTraderTierQuestCount(pvp, counter), 1);
	assert.equal(getCompletedTraderTierQuestCount(pve, counter), 0);
	assert.equal(getCompletedTraderTierQuestCount(kord, counter), 0);
	assert.equal(getCompletedTraderTierQuestCount(pvp, counter), 1);
});

test("unlisted task credit only increases the specified trader tier", () => {
	const counts = buildCompletedTraderTierQuestCounts(
		[makeQuest("tracked")],
		{ tracked: true },
		{ "6a20540cf1b67a977cc5a088": 2, unknown: 8 },
	);
	assert.equal(getCompletedTraderTierQuestCount(counts, { trader: "Prapor", tier: 1 }), 3);
	assert.equal(getCompletedTraderTierQuestCount(counts, { trader: "Prapor", tier: 2 }), 0);
	assert.equal(getCompletedTraderTierQuestCount(counts, { trader: "Therapist", tier: 1 }), 0);
});

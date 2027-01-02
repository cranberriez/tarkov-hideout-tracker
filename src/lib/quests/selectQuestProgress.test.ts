import { cachedRows, mergeSnapshot } from "../query/quest-progress-cache";
import test from "node:test";
import assert from "node:assert/strict";
import { compactProgressRow, selectQuestProgress } from "./selectQuestProgress";
import { expandQuestProgress, expandQuestSummaries, compactQuestSummary } from "./quest-summary-payload";
import { toQuestSummary } from "./quest-summary";
import { buildMultipleChoiceQuestGroups } from "./quest-failures";
import { countCompletedTraderTierQuests } from "./quest-trader-completion-gates";
import type { QuestSummaryPayload } from "../../types/quest-workspace";

function row(id: string, requires: string[] = [], fails: string[] = []): QuestSummaryPayload {
	return compactQuestSummary(
		toQuestSummary({
			id,
			name: id,
			normalizedName: id,
			experience: 0,
			trader: { id: "54cb57776803fa99248b456e", name: "Therapist", normalizedName: "therapist" },
			traderRequirements: [],
			otherRequirements: [],
			objectives: [],
			taskRequirements: requires.map((parent) => ({ task: { id: parent, name: parent }, status: ["complete"] })),
			failConditions: fails.map((task) => ({
				type: "taskStatus",
				description: task,
				id: task,
				task: { id: task },
				status: ["complete"],
			})),
		}),
	);
}
test("progress includes both cascade directions and automatic failures without unrelated siblings", () => {
	const rows = [
		row("a"),
		row("b", ["a"]),
		row("root", ["b"]),
		row("d", ["root"]),
		row("e", ["d"]),
		row("sibling", ["b"]),
		row("blocked", [], ["a"]),
	];
	assert.equal(selectQuestProgress(rows, "missing"), null);
	const scope = selectQuestProgress(rows, "root")!;
	assert.deepEqual(
		scope.map((q) => q.id),
		["a", "b", "root", "d", "e", "blocked"],
	);
	assert.ok(scope.every((q) => !("objectiveSearchText" in q)));
});
test("partial failure chains cannot create a spurious multiple-choice pair", () => {
	const rows = [row("a", [], ["b"]), row("b", [], ["a", "c"]), row("c", [], ["b"])];
	const scope = selectQuestProgress(rows, "a")!;
	assert.deepEqual(
		scope.map((q) => q.id),
		["a", "b", "c"],
	);
	assert.equal(buildMultipleChoiceQuestGroups(scope).has("a"), false);
});
test("a trader gate counts local IDs outside the prerequisite chain and updates after undo", () => {
	const root = row("root");
	root.otherRequirements = [
		{ type: "globalVariable", variableId: "6a20540cf1b67a977cc5a088", compareMethod: ">=", value: 2 },
	];
	const rows = [root, { ...row("eligible"), traderId: "54cb50c76803fa8b248b4571" }, row("other")];
	const scope = selectQuestProgress(rows, "root")!;
	assert.deepEqual(
		scope.map((q) => q.id),
		["root", "eligible"],
	);
	const quests = expandQuestProgress(scope, expandQuestSummaries(rows)[0]);
	const count = (completed: boolean) =>
		countCompletedTraderTierQuests(quests, { eligible: completed, other: true }, { trader: "Prapor", tier: 1 });
	assert.equal(count(true), 1);
	assert.equal(count(false), 0);
});

test("a drawer only covers its requested root until the workspace refreshes the mode", () => {
	const index = [row("a"), row("b", ["a"]), row("c"), row("d", ["c"])].map(compactProgressRow);
	const first = mergeSnapshot(undefined, "12", selectQuestProgress(index, "a")!, "a");
	assert.deepEqual(cachedRows(first, "12", "a"), index.slice(0, 2));
	assert.equal(cachedRows(first, "12", "b"), null);
	assert.equal(cachedRows(first, "13", "a"), null);
	const second = mergeSnapshot(first, "12", selectQuestProgress(index, "c")!, "c");
	assert.deepEqual(cachedRows(second, "12", "a"), index.slice(0, 2));
	const warmed = mergeSnapshot(second, "12", index);
	assert.deepEqual(cachedRows(warmed, "12", "d"), index.slice(2));
	assert.equal(warmed?.scopes, undefined);
	assert.equal(mergeSnapshot(warmed, "12", index, "b"), undefined);
	assert.equal(mergeSnapshot(warmed, "11", index), undefined);
	assert.equal(mergeSnapshot(warmed, "13", []), undefined);
	assert.equal(mergeSnapshot(warmed, "13", index, "missing"), undefined);
	const newer = mergeSnapshot(warmed, "13", index.slice(2), "d");
	assert.equal(cachedRows(newer, "13", "a"), null);
	assert.equal(cachedRows(newer, "12", "d"), null);
	assert.equal("objectiveSearchText" in index[0], false);
});

test("pool members are available for drawer progress without their prerequisite chains or unrelated tier peers", () => {
	const root = row("root");
	const variableId = "6a4e4ab3ecd1145894d00990";
	root.otherRequirements = [
		{ type: "globalVariable", variableId, value: 1 },
		{ type: "questPool", variableId, quests: ["eligible"], value: 1 },
	];
	const scope = selectQuestProgress([root, row("eligible", ["parent"]), row("parent"), row("other")], "root");
	assert.deepEqual(
		scope?.map((q) => q.id),
		["root", "eligible"],
	);
});

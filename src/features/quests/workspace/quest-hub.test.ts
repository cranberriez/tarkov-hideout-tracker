import assert from "node:assert/strict";
import test from "node:test";
import type { QuestSummary } from "@/types/quests";
import { missingReferenceSteps, referenceLine, orderedSteps, stepSource } from "./quest-supplements";
import { buildQuestHub, visibleForSeason } from "./quest-hub";
import { modeHref, questViewPath } from "../../../lib/entity-routes";

function quest(id: string, ...maps: string[]) {
	return {
		id,
		name: id,
		taskRequirements: [],
		normalizedName: id,
		objectiveMaps: maps.map((name) => ({ id: name, name, normalizedName: name })),
	} as QuestSummary;
}

test("season membership follows the character, not just the mode or release date", () => {
	const winter = quest("6b23954a94fc85aa490af7d4");
	const ragman = quest("6afff81825e7cd0e1237ed7f");
	const seasonTwo = quest("untar-control-lay-the-cable");
	const seasonOne = quest("kord-breach-cast-the-net");
	const list = [winter, ragman, seasonOne, seasonTwo];
	assert.deepEqual(
		buildQuestHub("events", list, "season-1").map((g) => g.quests),
		[[seasonOne]],
	);
	assert.deepEqual(
		buildQuestHub("events", list, "season-2").map((g) => g.quests),
		[[winter], [seasonTwo]],
	);
	assert.deepEqual(buildQuestHub("events", []), []);
	assert.deepEqual(
		list.filter((q) => visibleForSeason(q, "season-1")),
		[seasonOne],
	);
	assert.ok(visibleForSeason(ragman, "season-2"));
	assert.ok(!visibleForSeason(seasonOne, "season-2"));
	assert.equal(modeHref("KORD", questViewPath("events")), "/untar/quests/events");
});

test("raid maps deduplicate variants and retain multi-map quests and maps without art", () => {
	const multi = quest("multi", "night-factory", "factory", "the-lab", "the-lab-dark", "end-of-the-line");
	const maps = buildQuestHub("maps", [multi, quest("any")]);
	assert.deepEqual(
		maps.filter((g) => g.quests.length).map((g) => [g.key, g.quests.length]),
		[
			["factory", 1],
			["the-lab", 1],
			["end-of-the-line", 1],
		],
	);
	assert.ok(maps.some((g) => g.key === "woods"));
	assert.deepEqual(
		maps.slice(0, 3).map((g) => g.key),
		["ground-zero", "streets-of-tarkov", "interchange"],
	);
	assert.deepEqual(
		maps.slice(-4).map((g) => g.key),
		["the-lab", "icebreaker", "the-labyrinth", "end-of-the-line"],
	);
});

test("map lines include access quests and exclude unrelated all-map objectives", () => {
	const access = quest("67a09636b8725511260bc421", "ground-zero");
	const bunker = quest("enclosed", "the-labyrinth");
	bunker.taskRequirements = [{ task: { id: access.id, name: access.name }, status: ["complete"] }];
	const frozen = quest("ice", "icebreaker");
	const later = quest("the-guiding-hand-blind-ones", "woods");
	const intro = quest("the-guiding-hand-trails", "woods");
	const groups = buildQuestHub("lines", [
		bunker,
		access,
		frozen,
		later,
		intro,
		quest("multi", "customs", "end-of-the-line"),
	]);
	assert.deepEqual(
		groups.map((g) => g.quests),
		[[access, bunker], [frozen], [intro, later]],
	);
});

test("catalog arrivals supersede only their own reference steps", () => {
	for (const [key, name] of [
		["season-2", "untar-control-lay-the-cable"],
		["season-1", "kord-breach-cast-the-net"],
		["end-of-the-line", "the-guiding-hand-trails"],
	]) {
		const line = referenceLine(key)!;
		assert.equal(missingReferenceSteps(line, [quest(name)]).length, line.steps.length - 1);
		assert.equal(missingReferenceSteps(line, []).length, line.steps.length);
	}
});

test("nonseasonal previews keep seasonal progress out and replace only published Christmas steps", () => {
	const winter = { ...quest("6b23950e626dbe7e720e00a7"), name: "Christmas Dinner" };
	const groups = buildQuestHub("events", [winter, quest("untar-control-lay-the-cable")], null, "season-2");
	assert.deepEqual(
		groups.map((g) => [g.key, g.quests]),
		[
			["winter", [winter]],
			["season-2", []],
		],
	);
	assert.equal(missingReferenceSteps(referenceLine("winter", false)!, [winter]).length, 3);
	assert.ok(referenceLine("winter", true)!.steps.every((step) => !step.description));
	assert.deepEqual(
		buildQuestHub("events", [], "season-1", "season-2").map((g) => g.key),
		["season-1"],
	);
	assert.equal(buildQuestHub("events", [], null, "season-2").length, 2);
});

test("the guide interleaves catalog quests with the three parallel trials and stops at Invitation", () => {
	const guide = referenceLine("end-of-the-line")!;
	const mark = quest("the-guiding-hand-the-mark");
	const trails = quest("the-guiding-hand-trails");
	const extra = quest("unrelated");
	const { steps, extra: remaining } = orderedSteps(guide, [mark, extra, trails]);
	assert.deepEqual(
		steps.map((row) => row.number),
		["01", "02", "03", "3A", "3B", "3C", "04"],
	);
	assert.deepEqual(
		steps.filter((row) => row.quest).map((row) => row.quest),
		[trails, mark],
	);
	assert.deepEqual(remaining, [extra]);
	assert.equal(steps.at(-1)?.step.name, "Invitation");
	assert.equal(steps.at(-1)?.step.objectives?.length, 10);
	assert.ok(stepSource(guide, steps.at(-1)!.step)?.endsWith("The_Guiding_Hand_-_Invitation"));
});

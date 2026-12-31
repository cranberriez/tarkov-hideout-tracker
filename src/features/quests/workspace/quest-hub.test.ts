import assert from "node:assert/strict";
import test from "node:test";
import type { QuestSummary } from "@/types/quests";
import { missingReferenceSteps, referenceLine } from "./quest-supplements";
import { buildQuestHub, visibleForSeason } from "./quest-hub";
import { modeHref, questViewPath } from "../../../lib/entity-routes";

function quest(id: string, ...maps: string[]) {
	return {
		id,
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
	assert.equal(modeHref("KORD", questViewPath("events")), "/kord/quests?view=events");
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
});

test("map lines include access quests and exclude unrelated all-map objectives", () => {
	const access = quest("67a09636b8725511260bc421", "ground-zero");
	const bunker = quest("enclosed", "the-labyrinth");
	const frozen = quest("ice", "icebreaker");
	const later = quest("the-guiding-hand-blind-ones", "woods");
	const intro = quest("the-guiding-hand-trails", "woods");
	const groups = buildQuestHub("lines", [
		access,
		bunker,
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

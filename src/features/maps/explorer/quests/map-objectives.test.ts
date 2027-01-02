import test from "node:test";
import assert from "node:assert/strict";
import type { QuestObjectiveShootType } from "@/types/quests";
import type { MapMarker } from "../../tarkov-map";
import { isKillOnMap, separateQuestMarkers, targetOf } from "./map-objectives";

const kill: QuestObjectiveShootType = {
	id: "objective",
	type: "shoot",
	count: 5,
	description: "Eliminate Scavs on Customs",
	optional: false,
	target: "Savage",
	targetNames: ["Scav", "Scavs", "Sniper"],
	bodyParts: [],
};
const customs = { id: "customs", name: "Customs", normalizedName: "customs" };

test("kill checklist accepts unrestricted kills and checks map restrictions and shot type", () => {
	assert.equal(isKillOnMap(kill, "woods"), true);
	assert.equal(isKillOnMap({ ...kill, maps: [customs] }, "customs"), true);
	assert.equal(isKillOnMap({ ...kill, maps: [customs] }, "woods"), false);
	assert.equal(isKillOnMap({ ...kill, locations: [{ map: customs, outline: [], source: "zone" }] }, "woods"), false);
	assert.equal(isKillOnMap({ ...kill, shotType: "hit" }, "customs"), false);
	assert.equal(isKillOnMap({ ...kill, type: "visit" }, "customs"), false);
});

test("kill labels collapse enemy aliases but keep distinct named bosses", () => {
	assert.equal(targetOf(kill), "Scavs");
	assert.equal(
		targetOf({ ...kill, description: "Eliminate the Goons", targetNames: ["Knight", "Big Pipe", "Knight"] }),
		"Knight / Big Pipe",
	);
});

test("stacked quest markers separate across floors without moving the underlying location", () => {
	const marker: MapMarker = {
		id: "ground",
		position: { x: 1, y: 0, z: 1 },
		layer: "quests",
		groups: ["find"],
		tags: [],
	};
	const above = { ...marker, id: "upstairs", position: { ...marker.position, y: 8 } };
	const other = { ...marker, id: "elsewhere", position: { ...marker.position, x: 10 } };
	const shown = separateQuestMarkers([marker, above, other]);
	assert.deepEqual(
		shown.map((m) => m.slot),
		[{ index: 0, of: 2 }, { index: 1, of: 2 }, undefined],
	);
	assert.equal(shown[1].position, above.position);
	assert.equal(marker.slot, undefined);
});

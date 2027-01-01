import assert from "node:assert/strict";
import test from "node:test";
import { STATION_IDS, STATIC_STATIONS } from "../../lib/data/static-stations";
import { selectDraftGameEdition, setupLevels, type SetupDraft } from "./setup-draft";

test("Advanced Hideout raises only eligible untouched levels on opt-in", () => {
	const { stash, heating, vents, generator } = STATION_IDS;
	const draft: SetupDraft = {
		gameMode: "KORD",
		gameEdition: "Left Behind",
		editionBonusesAppliedFor: "Left Behind",
		hideoutModifier: "advanced",
		stationLevels: { [stash]: 2, [heating]: 3, [vents]: 0 },
	};
	const levels = setupLevels(draft, STATIC_STATIONS, new Set([vents]), null);
	assert.equal(levels[stash], 2);
	assert.equal(levels[heating], 3);
	assert.equal(levels[vents], 0);
	assert.equal(levels[generator], 1);
	assert.equal(levels[STATION_IDS["defective-wall"]], 6);
	for (const slug of [
		"solar-power",
		"air-filtering-unit",
		"weapon-rack",
		"library",
		"booze-generator",
		"cultist-circle",
	] as const)
		assert.equal(levels[STATION_IDS[slug]] ?? 0, 0, slug);
	const unheard = selectDraftGameEdition(draft, "Unheard", STATIC_STATIONS);
	const bonuses = setupLevels(unheard, STATIC_STATIONS, new Set(), null);
	assert.equal(bonuses[stash], 4);
	assert.equal(bonuses[STATION_IDS["cultist-circle"]], 1);
	assert.equal(bonuses[STATION_IDS["gear-rack"]], 1);
	assert.equal(draft.stationLevels[generator], undefined);
	assert.equal(setupLevels(draft, STATIC_STATIONS, new Set(), "advanced"), draft.stationLevels);
	assert.equal(
		setupLevels({ ...draft, hideoutModifier: "ref" }, STATIC_STATIONS, new Set(), null),
		draft.stationLevels,
	);
	assert.equal(setupLevels({ ...draft, gameMode: "PVE" }, STATIC_STATIONS, new Set(), null), draft.stationLevels);
});

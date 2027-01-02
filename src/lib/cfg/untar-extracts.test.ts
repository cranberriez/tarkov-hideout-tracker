import assert from "node:assert/strict";
import test from "node:test";
import { getUntarExtract } from "./untar-extracts";

test("Woods Outskirts shares an ID with a Scav exit but GPS is a seasonal PMC rule", () => {
	const id = "5e2529edb827c041cb4198afb28b8c1ded6eace9";
	const rule = getUntarExtract("KORD", "season-2", "pmc", "woods", id);
	assert.deepEqual(rule?.conditions, [{ kind: "carry", itemId: "6b0c1d4a64f2b83e5e03d3f8", evidence: "corroborated" }]);
	for (const mode of ["PVP", "PVE"] as const)
		assert.equal(getUntarExtract(mode, "season-2", "pmc", "woods", id), undefined);
	for (const season of ["season-1", null] as const)
		assert.equal(getUntarExtract("KORD", season, "pmc", "woods", id), undefined);
	assert.equal(getUntarExtract("KORD", "season-2", "scav", "woods", id), undefined);
	assert.equal(getUntarExtract("KORD", "season-2", "pmc", "customs", id), undefined);
	assert.equal(getUntarExtract("KORD", "season-2", "pmc", "woods", "Outskirts"), undefined);
});

test("timings use elapsed minutes and do not invent unknown unlock times", () => {
	const lookup = (map: string, id: string) => getUntarExtract("KORD", "season-2", "pmc", map, id)?.conditions[0];
	assert.deepEqual(lookup("interchange", "714a00d27d6ac36ca35a714c54b5517b32373914"), {
		kind: "delayed",
		afterMinutes: 15,
		evidence: "corroborated",
	});
	assert.deepEqual(lookup("woods", "66f71d2b38d7af05a0fa888343dda2d5df97b314"), {
		kind: "delayed",
		evidence: "corroborated",
	});
});

test("compound requirements are retained and uncertain skill thresholds flagged", () => {
	const pipeline = getUntarExtract(
		"KORD",
		"season-2",
		"pmc",
		"interchange",
		"a4eda5696382702ab6c5eab2a5206755a46480af",
	);
	assert.deepEqual(
		pipeline?.conditions.map((c) => c.kind),
		["noBackpack", "skill", "solo"],
	);
	for (const [map, id] of [
		["ground-zero", "58b21021d80db728cd7db688a00677980593bf85"],
		["ground-zero-21", "5387acd72c276344eeda02f776243dd2ccc504cd"],
	]) {
		assert.deepEqual(getUntarExtract("KORD", "season-2", "pmc", map, id)?.conditions[0], {
			kind: "skill",
			skill: "Endurance",
			level: 5,
			evidence: "disputed",
		});
	}
});

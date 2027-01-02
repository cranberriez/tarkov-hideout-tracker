import assert from "node:assert/strict";
import test from "node:test";
import type { GameMapData } from "../tarkov-map/data";
import { buildMarkers } from "../tarkov-map/markers";
import { withExtractRequirements } from "./extract-requirements";

const outskirts = "5e2529edb827c041cb4198afb28b8c1ded6eace9";
const position = { x: 1, y: 0, z: 2 };
const pmc = { name: "Outskirts", position, id: outskirts, faction: "pmc" };
const noItems = () => undefined;

function markers(...extracts: GameMapData["extracts"]) {
	return buildMarkers({ extracts } as GameMapData);
}

test("shared marker retains the PMC source in either order, even when Scav IDs coincide", () => {
	for (const id of ["scav-id", outskirts]) {
		const scav = { ...pmc, faction: "scav", id };
		for (const pair of [
			[scav, pmc],
			[pmc, scav],
		]) {
			const base = markers(...pair);
			assert.equal(base.length, 1);
			const result = (visible: boolean, labels: boolean) =>
				withExtractRequirements(base, "KORD", "season-2", "woods", visible, labels, noItems)[0];
			assert.equal(result(true, true).hint, "PMC · GPS");
			assert.equal(result(true, false).hint, undefined);
			assert.deepEqual(result(true, false).details, result(true, true).details);
			assert.deepEqual(result(true, false).details?.at(-1), { label: "UNTAR PMC", value: "Carry GPS" });
			assert.equal(result(false, true), base[0]);
		}
		const base = markers(scav);
		assert.equal(withExtractRequirements(base, "KORD", "season-2", "woods", true, true, noItems)[0], base[0]);
	}
});

test("other modes and seasons keep the original provider rows", () => {
	const base = markers(pmc);
	for (const [mode, season] of [
		["PVE", "season-2"],
		["PVP", "season-2"],
		["KORD", "season-1"],
		["KORD", null],
	] as const)
		assert.equal(withExtractRequirements(base, mode, season, "woods", true, true, noItems), base);
});

test("provider requirements coexist with approximate elapsed times and uncertainty", () => {
	const base = markers({
		...pmc,
		id: "59c2c12e375a1b45a8e5ac1a32c5581b593aa4df",
		switches: ["power"],
		transferItem: { item: "5449016a4bdc2d6f028b456f", count: 5000 },
	});
	const [result] = withExtractRequirements(base, "KORD", "season-2", "customs", true, true, noItems);
	assert.deepEqual(result.details?.slice(0, -1), base[0].details);
	assert.equal(result.hint, "Opens ~10 min in?");
	assert.match(result.details?.at(-1)?.value ?? "", /10 min after raid start \(reported\)/);
	const [unknown] = withExtractRequirements(base, "KORD", "season-2", "woods", true, true, noItems);
	assert.equal(unknown.hint, undefined);
	assert.equal(unknown.details?.at(-1)?.value, "Unknown");
});

import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { assemble, type Snapshot } from "./model";
import { report, summary } from "./report";

// Replay the last completed local export with no database connection or worker running.
export async function verify(root: string) {
	const latest = (await readdir(root, { withFileTypes: true }))
		.filter((entry) => entry.isDirectory() && /^\d{4}-\d\d-\d\dT/.test(entry.name))
		.map((entry) => entry.name)
		.sort()
		.at(-1);
	if (!latest) throw new Error("No completed catalog");
	const results = [];
	for (const mode of TARKOV_JSON_GAME_MODES) {
		const json = await readFile(join(root, latest, mode + ".json"), "utf8");
		const { format, market, missing, ...catalog } = JSON.parse(json) as Snapshot;
		assert.equal(catalog.mode, mode);
		assert.equal(format, 1);
		assert.deepEqual(assemble(catalog, market).missing, missing);
		results.push(report(json));
	}
	console.log("Verified", latest);
	console.log(summary(results));
}

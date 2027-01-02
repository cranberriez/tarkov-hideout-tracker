import assert from "node:assert/strict";
import { releases } from "./releases";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
import { indexSnapshot } from "../../src/lib/catalog/local";
import { assemble, type Snapshot } from "./model";
import { report, summary } from "./report";

// Replay the last completed local export with no database connection or worker running.
export async function verify(root: string) {
	const latest = (await releases(root)).at(-1);
	if (!latest) throw new Error("No completed catalog");
	const results = [];
	for (const mode of TARKOV_JSON_GAME_MODES) {
		const json = await readFile(join(root, latest, mode + ".json"), "utf8");
		const { format, market, missing, ...catalog } = JSON.parse(json) as Snapshot;
		assert.equal(catalog.mode, mode);
		assert.equal(format, 1);
		assert.deepEqual(assemble(catalog, market).missing, missing);
		const local = indexSnapshot({ ...catalog, market, missing, format }, mode);
		assert.ok((await local.requirements()).stations.length);
		for (const id of new Set([
			catalog.crafts[0].productItemId,
			catalog.barters[0].offeredItemId,
			catalog.stations.flatMap((s) => s.levels).flatMap((l) => l.itemRequirements)[0].itemId,
		])) {
			const [relations, usage, tree] = await Promise.all([
				local.view("relations", id),
				local.view("usage", id),
				local.view("acquisition", id),
			]);
			assert.ok("item" in relations && relations.item?.id === id && !Object.values(relations.errors).some(Boolean));
			assert.ok("usedInCrafts" in usage && usage.items.some((item) => item.id === id));
			assert.ok("rootItemId" in tree && tree.rootItemId === id && !Object.values(tree.errors).some(Boolean));
		}
		results.push(report(json));
	}
	console.log("Verified", latest);
	console.log(summary(results));
}

import { higherLower, traderAlibi } from "../../src/lib/catalog/games";
import { buildCluePools } from "../../src/features/games/trader-alibi/trader-alibi-model";
import { getSitemapPaths, sitemapPaths } from "../../src/server/queries/getSitemapPaths";
import { decodeSearchManifest } from "../../src/lib/search/manifest";
import { getCompletedItemsConversionData } from "../../src/lib/catalog/getCompletedItemsConversionData";
import { getLegacyProfileConversionData } from "../../src/lib/catalog/getLegacyProfileConversionData";
import { validateDataStatusPayload } from "../../src/lib/query/status";
import { hideout, recipes, profit } from "../../src/lib/catalog/hideout";
import { workspace, previewItems, details, progress } from "../../src/lib/catalog/quests";
import { getItemChecklistPageData } from "../../src/lib/catalog/getItemChecklistPageData";
import { getKappaChecklistPageData } from "../../src/lib/catalog/getKappaChecklistPageData";
import assert from "node:assert/strict";
import { releases } from "./releases";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_TARKOV_JSON_GAME_MODE, TARKOV_JSON_GAME_MODES } from "../../src/lib/game-mode";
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
		const game = higherLower(local.snapshot);
		assert.ok(new Set(game.items.map((i) => i.value)).size > 1, mode + " needs distinct playable prices");
		assert.ok(
			buildCluePools(traderAlibi(local.snapshot), decodeSearchManifest(local.search, mode).items).size > 1,
			mode + " needs multiple traders",
		);
		if (mode === DEFAULT_TARKOV_JSON_GAME_MODE) {
			assert.deepEqual(sitemapPaths(local.snapshot), await getSitemapPaths(local.repo));
		} else assert.throws(() => sitemapPaths(local.snapshot), /sitemap mode/);
		assert.ok((await local.requirements()).stations.length);
		assert.equal(validateDataStatusPayload(local.status, mode).releaseId, catalog.version);
		assert.equal((await getLegacyProfileConversionData(mode, local.repo)).stations.length, catalog.stations.length);
		assert.ok((await getCompletedItemsConversionData(mode, local.repo)).items.length);
		const other = TARKOV_JSON_GAME_MODES.find((m) => m !== mode)!;
		await assert.rejects(local.repo.quests.getAll(other), /mode mismatch/);
		const stationId = catalog.crafts[0].stationId;
		const checklist = await getItemChecklistPageData(mode, local.repo, { includePrices: false });
		assert.ok(checklist.items?.length && checklist.stations?.length);
		const kappa = await getKappaChecklistPageData(mode, local.repo, { includePrices: false });
		assert.ok(kappa.collectorQuest && kappa.items.length);
		assert.ok((await hideout(local)).stations?.length);
		assert.ok((await hideout(local, stationId)).stations?.some((station) => station.id === stationId));
		for (const graph of [await recipes(local, stationId), await profit(local)]) {
			assert.ok(graph.items?.length && Object.values(graph.errors).every((error) => error === null));
		}
		const index = await workspace(local, null);
		const questId = index.quests?.[0]?.id;
		assert.ok(questId && !index.error);
		assert.equal((await previewItems(local, null)).error, null);
		assert.ok((await progress(local, questId, null)).rows?.length);
		const detail = await details(local, [questId], null);
		assert.equal(detail.catalogVersion, catalog.version);
		assert.equal(detail.quests?.[0]?.id, questId);
		assert.equal(local.item(catalog.items[0].id)?.id, catalog.items[0].id);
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

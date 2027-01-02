import assert from "node:assert/strict";
import test from "node:test";
import { DEV_QUEST_ID, DEV_QUEST_QUERY } from "../../features/quests/dev-quest-fixture";
import type { FullQuest } from "../../types/quests";
import type { LocalCatalog } from "./local";
import { details, previewItems, progress, workspace } from "./quests";

for (const mode of ["regular", "pve", "pvp-season"] as const) {
	test(`local ${mode} quest views share the index, isolate fixtures and preserve missing IDs`, async () => {
		const quest: FullQuest = {
			id: "quest",
			name: mode,
			normalizedName: mode,
			experience: 1,
			trader: { id: "trader", name: "Trader", normalizedName: "trader" },
			taskRequirements: [],
			traderRequirements: [],
			otherRequirements: [],
			objectives: [
				{
					id: "objective",
					type: "findItem",
					description: "Find a battery",
					count: 1,
					optional: false,
					foundInRaid: true,
					itemIds: ["battery"],
				},
			],
		};
		let reads = 0;
		const catalog = {
			mode,
			version: "7",
			repo: {
				quests: {
					getIndexSource: async (requested: string) => {
						assert.equal(requested, mode);
						reads++;
						return { data: [quest], updatedAt: 1 };
					},
					getByIds: async () => ({ data: { quest }, updatedAt: 1 }),
				},
				items: { getByIds: async () => ({ data: {}, updatedAt: 1 }) },
			},
		} as LocalCatalog;
		const [index, previews, scope] = await Promise.all([
			workspace(catalog, null),
			previewItems(catalog, null),
			progress(catalog, "quest", null),
		]);
		assert.equal(reads, 1);
		assert.equal(index.catalogVersion, "7");
		assert.equal(index.quests?.find((row) => row.id === "quest")?.name, mode);
		assert.deepEqual(previews.unresolvedItemIds, ["battery"]);
		assert.ok(previews.error);
		assert.equal(scope.rows?.[0].id, "quest");
		assert.ok((await progress(catalog, "absent", null)).error);
		const batch = await details(catalog, ["quest", DEV_QUEST_ID], null);
		assert.deepEqual(batch.unresolvedQuestIds, [DEV_QUEST_ID]);
		assert.deepEqual(batch.unresolvedItemIds, ["battery"]);
		assert.equal(batch.catalogVersion, "7");
		assert.ok((await workspace(catalog, DEV_QUEST_QUERY)).quests?.some((q) => q.id === DEV_QUEST_ID));
		assert.ok(!index.quests?.some((q) => q.id === DEV_QUEST_ID));
		assert.equal((await details(catalog, [DEV_QUEST_ID], DEV_QUEST_QUERY)).quests?.[0].id, DEV_QUEST_ID);
	});
}

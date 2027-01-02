import { DEV_QUEST_FIXTURES, DEV_QUEST_QUERY } from "../../features/quests/dev-quest-fixture";
import { SHOW_REMOVED_QUESTS } from "../../features/quests/quest-feature-flags";
import type { QuestWorkspaceIndexData } from "../../types/quest-workspace";
import { selectQuestProgress } from "../quests/selectQuestProgress";
import { getQuestDetailsData } from "./getQuestDetailsData";
import { getQuestPreviewItems, getQuestWorkspaceIndex } from "./getQuestWorkspaceIndex";
import type { LocalCatalog } from "./local";

function options(devQuery: string | null) {
	return {
		showRemovedQuests: SHOW_REMOVED_QUESTS,
		displayQuestAdditions: devQuery === DEV_QUEST_QUERY ? DEV_QUEST_FIXTURES : [],
	};
}

// Index and previews mount concurrently. Keep one preparation per snapshot and fixture selection.
const indexes = new WeakMap<LocalCatalog, Map<boolean, Promise<QuestWorkspaceIndexData>>>();

export function workspace(catalog: LocalCatalog, devQuery: string | null) {
	const cache = indexes.get(catalog) ?? new Map<boolean, Promise<QuestWorkspaceIndexData>>();
	indexes.set(catalog, cache);
	const fixtures = devQuery === DEV_QUEST_QUERY;
	const cached = cache.get(fixtures);
	if (cached) return cached;
	const index = getQuestWorkspaceIndex(catalog.mode, catalog.repo, options(devQuery)).then((data) => {
		if (data.error) cache.delete(fixtures);
		return { ...data, catalogVersion: catalog.version };
	});
	cache.set(fixtures, index);
	return index;
}

export async function previewItems(catalog: LocalCatalog, devQuery: string | null) {
	return getQuestPreviewItems(catalog.mode, catalog.repo, await workspace(catalog, devQuery));
}

export async function details(catalog: LocalCatalog, ids: string[], devQuery: string | null) {
	const batch = await getQuestDetailsData(catalog.mode, ids, catalog.repo, options(devQuery));
	return { ...batch, catalogVersion: catalog.version };
}

export async function progress(catalog: LocalCatalog, rootId: string, devQuery: string | null) {
	const index = await workspace(catalog, devQuery);
	const rows = index.quests ? selectQuestProgress(index.quests, rootId) : null;
	return {
		rootId,
		rows,
		catalogVersion: catalog.version,
		error: index.error ?? (rows ? null : "Quest missing from index."),
	};
}

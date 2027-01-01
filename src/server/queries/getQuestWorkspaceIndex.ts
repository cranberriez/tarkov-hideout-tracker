import type { TarkovDataMode } from "@/types/common";
import { DatabaseTransientReadError } from "../db/errors";
import type { QuestPreviewItems, QuestWorkspaceIndexData } from "@/types/quest-workspace";
import { toQuestWorkspaceItem } from "./quest-workspace-items";
import type { TarkovDataRepository } from "@/server/repositories/tarkov-data/types";
import { toQuestSummary } from "../../lib/quests/quest-summary";
import { compactQuestSummary } from "../../lib/quests/quest-summary-payload";
import { prepareQuestDataForMode } from "../../lib/quests/quest-preparation";
import { prepareQuestsForDisplay } from "../../lib/quests/removed-quests";
import { orderQuestsByPrerequisites } from "../../lib/quests/quest-ordering";
import { getDefaultRepository } from "./query-utils";
import type { QuestWorkspaceQueryOptions } from "./getQuestWorkspacePageData";

export async function getQuestPreviewItems(
	mode: TarkovDataMode,
	repo: TarkovDataRepository,
	index: QuestWorkspaceIndexData,
): Promise<QuestPreviewItems> {
	if (!index.quests)
		return { items: {}, unresolvedItemIds: [], error: "Quest index unavailable.", retryable: index.retryable };
	const ids = [...new Set(index.quests.flatMap((q) => q.itemNeeds?.map((need) => need.itemId) ?? []))];
	if (!ids.length) return { items: {}, unresolvedItemIds: [], error: null };
	try {
		const { data } = await repo.items.getByIds(mode, ids, { includeOffers: false });
		const unresolvedItemIds = ids.filter((id) => !data[id]);
		return {
			items: Object.fromEntries(ids.filter((id) => data[id]).map((id) => [id, toQuestWorkspaceItem(data[id])])),
			unresolvedItemIds,
			error: unresolvedItemIds.length ? "Some quest items are unavailable." : null,
		};
	} catch (error) {
		return {
			items: {},
			unresolvedItemIds: ids,
			error: "Quest item previews could not be loaded.",
			retryable: error instanceof DatabaseTransientReadError,
		};
	}
}

/** No item, offer, price, reward, or full objective reads on the workspace entry path. */
export async function getQuestWorkspaceIndex(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options: Omit<QuestWorkspaceQueryOptions, "includePrices"> = {},
): Promise<QuestWorkspaceIndexData> {
	try {
		const repo = repository ?? (await getDefaultRepository());
		if (!repo.quests.getIndexSource) throw new Error("Quest index projection is unavailable");
		const source = await repo.quests.getIndexSource(mode);
		const quests = orderQuestsByPrerequisites([
			...prepareQuestsForDisplay(prepareQuestDataForMode(source.data, mode), options.showRemovedQuests ?? false),
			...(options.displayQuestAdditions ?? []),
		]);
		return {
			quests: quests.map((quest) => compactQuestSummary(toQuestSummary(quest))),
			updatedAt: source.updatedAt,
			error: null,
		};
	} catch (error) {
		console.error("Quest index failure", mode, error instanceof Error ? error.name : "unknown");
		return {
			quests: null,
			updatedAt: null,
			error: "Quest index could not be loaded.",
			retryable: error instanceof DatabaseTransientReadError,
		};
	}
}

import type { TarkovDataMode } from "@/types/common";
import type { QuestPreviewItems, QuestWorkspaceIndexData } from "@/types/quest-workspace";
import { toQuestWorkspaceItem } from "./quest-workspace-items";
import type { TarkovDataRepository } from "@/types/catalog-repository";
import { toQuestSummary } from "../quests/quest-summary";
import { compactQuestSummary } from "../quests/quest-summary-payload";
import { prepareQuestDataForMode } from "../quests/quest-preparation";
import { prepareQuestsForDisplay } from "../quests/removed-quests";
import { orderQuestsByPrerequisites } from "../quests/quest-ordering";
import type { QuestDetailsQueryOptions } from "./getQuestDetailsData";

export async function getQuestPreviewItems(
	mode: TarkovDataMode,
	repo: TarkovDataRepository,
	index: QuestWorkspaceIndexData,
	isRetryable?: (error: unknown) => boolean,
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
			retryable: isRetryable?.(error) ?? false,
		};
	}
}

/** No item, offer, price, reward, or full objective reads on the workspace entry path. */
export async function getQuestWorkspaceIndex(
	mode: TarkovDataMode,
	repository: TarkovDataRepository | Promise<TarkovDataRepository>,
	options: QuestDetailsQueryOptions = {},
	isRetryable?: (error: unknown) => boolean,
): Promise<QuestWorkspaceIndexData> {
	try {
		const repo = await repository;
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
			retryable: isRetryable?.(error) ?? false,
		};
	}
}

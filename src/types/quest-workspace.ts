import type { FullQuest, QuestSummary, QuestTraderRequirement } from "./quests";
import type { ItemSummary } from "./items";

/** Wire form of a quest summary: traders are IDs, expanded with `expandQuestSummaries`. */
export type QuestSummaryPayload = Omit<QuestSummary, "trader" | "traderRequirements"> & {
	traderId: string;
	traderRequirements: (Omit<QuestTraderRequirement, "trader"> & { traderId: string })[];
};

export interface QuestWorkspaceIndexData {
	catalogVersion?: string;
	retryable?: boolean;
	quests: QuestSummaryPayload[] | null;
	updatedAt: number | null;
	error: string | null;
}

export interface QuestPreviewItems {
	retryable?: boolean;
	items: Record<string, ItemSummary>;
	unresolvedItemIds: string[];
	error: string | null;
}

export interface QuestDetailsData {
	catalogVersion?: string;
	quests: FullQuest[] | null;
	items: ItemSummary[] | null;
	requestedQuestIds: string[];
	unresolvedQuestIds: string[];
	unresolvedItemIds: string[];
	errors: { quests: string | null; items: string | null };
	freshness: { questsUpdatedAt: number | null; itemsUpdatedAt: number | null };
}

export type QuestProgressRow = Pick<
	QuestSummaryPayload,
	| "id"
	| "name"
	| "normalizedName"
	| "traderId"
	| "taskRequirements"
	| "failConditions"
	| "traderRequirements"
	| "otherRequirements"
	| "minPlayerLevel"
	| "requiredPrestige"
	| "factionName"
	| "removed"
	| "map"
>;
export interface QuestProgressData {
	catalogVersion?: string;
	rootId: string;
	rows: QuestProgressRow[] | null;
	error: string | null;
	retryable?: boolean;
}

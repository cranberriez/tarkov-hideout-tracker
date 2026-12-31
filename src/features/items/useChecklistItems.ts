"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useUserStore } from "@/lib/stores/useUserStore";
import { poolItems } from "@/lib/utils/item-pooling";
import { useStationGoals } from "@/features/hideout/useStationGoals";
import type { ItemSummary } from "@/types/items";
import type {
	DerivedQuestAnyOfGroup,
	DerivedQuestItemState,
	QuestAnyOfGroupEntry,
	QuestItemIndexEntry,
} from "@/lib/quests/quest-item-index";
import { deriveQuestAnyOfGroups, deriveQuestItemStates } from "@/lib/quests/quest-item-index";
import type { QuestAvailabilityQuest } from "@/lib/quests/quest-availability";
import { getFleaPrice } from "@/lib/utils/market-price";
import {
	compareChecklistEntries,
	itemChecklistSortValues,
	type ChecklistSort,
	type ChecklistSortValues,
} from "./checklist-sort";
import type { Station } from "@/types/hideout";

export interface ChecklistInput {
	sort: ChecklistSort;
	stations: Station[];
	itemById: Readonly<Record<string, ItemSummary>>;
	questItemIndex: QuestItemIndexEntry[];
	questAnyOfGroups: QuestAnyOfGroupEntry[];
	questAvailabilityQuests: QuestAvailabilityQuest[];
}

type MergedItem = {
	id: string;
	count: number;
	firCount: number;
	isTool: boolean;
	isHideout: boolean;
	isQuest: boolean;
	hideoutCount: number;
	hideoutFirCount: number;
	questCount: number;
	questFirCount: number;
	details?: ItemSummary;
	questState?: DerivedQuestItemState;
};

export type DisplayItem = MergedItem & { details: ItemSummary };
type QuestSlice = "all" | "pinned" | "unpinned" | "none";
export type DisplayEntry =
	{ type: "item"; key: string; item: DisplayItem } | { type: "group"; key: string; group: DerivedQuestAnyOfGroup };

export function useChecklistItems({
	sort,
	stations,
	itemById,
	questItemIndex,
	questAnyOfGroups,
	questAvailabilityQuests,
}: ChecklistInput) {
	const {
		itemCounts,
		stationLevels,
		hiddenStations,
		checklistViewMode,
		showHidden,
		hideCheap,
		cheapPriceThreshold,
		itemsSize,
		useCategorization,
		showFirOnly,
		itemSourceFilter,
		completedRequirements,
		extraTaskCounts,
		completedQuests,
		failedQuests,
		ignoredQuests,
		pinnedQuests,
		playerLevel,
		prestigeLevel,
		questTraderLoyaltyLevels,
		questFenceReputation,
		questFaction,
		itemShowPinnedQuestOnly,
		itemQuestVisibilityMode,
		itemQuestCustomLookahead,
		itemQuestCustomLevelLookahead,
		itemShowFutureFir,
		itemShowIgnored,
		itemIgnoreStationGoals,
	} = useUserStore(
		useShallow((state) => ({
			itemCounts: state.itemCounts,
			stationLevels: state.stationLevels,
			hiddenStations: state.hiddenStations,
			itemIgnoreStationGoals: state.itemIgnoreStationGoals,
			checklistViewMode: state.checklistViewMode,
			showHidden: state.showHidden,
			hideCheap: state.hideCheap,
			cheapPriceThreshold: state.cheapPriceThreshold,
			itemsSize: state.itemsSize,
			useCategorization: state.useCategorization,
			showFirOnly: state.showFirOnly,
			itemSourceFilter: state.itemSourceFilter,
			completedRequirements: state.completedRequirements,
			extraTaskCounts: state.extraTaskCounts,
			completedQuests: state.completedQuests,
			failedQuests: state.failedQuests,
			ignoredQuests: state.ignoredQuests,
			pinnedQuests: state.pinnedQuests,
			playerLevel: state.playerLevel,
			prestigeLevel: state.prestigeLevel,
			questTraderLoyaltyLevels: state.questTraderLoyaltyLevels,
			questFenceReputation: state.questFenceReputation,
			questFaction: state.questFaction,
			itemShowPinnedQuestOnly: state.itemShowPinnedQuestOnly,
			itemQuestVisibilityMode: state.itemQuestVisibilityMode,
			itemQuestCustomLookahead: state.itemQuestCustomLookahead,
			itemQuestCustomLevelLookahead: state.itemQuestCustomLevelLookahead,
			itemShowFutureFir: state.itemShowFutureFir,
			itemShowIgnored: state.itemShowIgnored,
		})),
	);
	const { caps: goalCaps } = useStationGoals(stations, { ignore: itemIgnoreStationGoals });

	const deriveOptions = useMemo(
		() => ({
			extraTaskCounts,
			completedQuests,
			failedQuests,
			ignoredQuests,
			pinnedQuests,
			playerLevel,
			prestigeLevel,
			faction: questFaction,
			traderLoyaltyLevels: questTraderLoyaltyLevels,
			fenceReputation: questFenceReputation,
			quests: questAvailabilityQuests,
			visibilityMode: itemQuestVisibilityMode,
			customLookahead: itemQuestCustomLookahead,
			customLevelLookahead: itemQuestCustomLevelLookahead,
			showFutureFir: itemShowFutureFir,
			showIgnored: itemShowIgnored,
		}),
		[
			extraTaskCounts,
			completedQuests,
			failedQuests,
			ignoredQuests,
			pinnedQuests,
			playerLevel,
			prestigeLevel,
			questFaction,
			questTraderLoyaltyLevels,
			questFenceReputation,
			questAvailabilityQuests,
			itemQuestVisibilityMode,
			itemQuestCustomLookahead,
			itemQuestCustomLevelLookahead,
			itemShowFutureFir,
			itemShowIgnored,
		],
	);

	const activeQuestStates = useMemo(
		() => deriveQuestItemStates(questItemIndex, deriveOptions),
		[deriveOptions, questItemIndex],
	);

	const activeQuestGroups = useMemo(
		() => deriveQuestAnyOfGroups(questAnyOfGroups, deriveOptions),
		[deriveOptions, questAnyOfGroups],
	);

	const groupedQuestDeductionsByItemId = useMemo(() => {
		const deductions = new Map<string, { count: number; firCount: number }>();
		for (const group of activeQuestGroups) {
			for (const itemId of group.itemIds) {
				const existing = deductions.get(itemId) ?? { count: 0, firCount: 0 };
				deductions.set(itemId, {
					count: existing.count + group.requiredCount,
					firCount: existing.firCount + group.requiredFirCount,
				});
			}
		}
		return deductions;
	}, [activeQuestGroups]);

	const questStateByItemId = useMemo(
		() =>
			new Map(
				activeQuestStates.map((state) => {
					const deduction = groupedQuestDeductionsByItemId.get(state.itemId);
					const requiredCount = Math.max(0, state.requiredCount - (deduction?.count ?? 0));
					const requiredFirCount = Math.max(0, state.requiredFirCount - (deduction?.firCount ?? 0));
					const pinnedRequiredCount = Math.max(0, state.pinnedRequiredCount - (deduction?.count ?? 0));
					const pinnedRequiredFirCount = Math.max(0, state.pinnedRequiredFirCount - (deduction?.firCount ?? 0));
					return [
						state.itemId,
						{
							...state,
							requiredCount,
							requiredFirCount,
							pinnedRequiredCount,
							pinnedRequiredFirCount,
						},
					] as const;
				}),
			),
		[activeQuestStates, groupedQuestDeductionsByItemId],
	);

	const allItemDetails = itemById;

	const pooledHideoutItems = useMemo(() => {
		return poolItems({
			stations,
			stationLevels,
			hiddenStations,
			showHidden,
			viewMode: checklistViewMode,
			completedRequirements,
			goalCaps,
		});
	}, [checklistViewMode, completedRequirements, goalCaps, hiddenStations, showHidden, stationLevels, stations]);

	const mergedPool = useMemo(() => {
		const merged = new Map<string, MergedItem>(
			pooledHideoutItems.map((item) => [
				item.id,
				{
					...item,
					hideoutCount: item.count,
					hideoutFirCount: item.firCount,
					questCount: 0,
					questFirCount: 0,
					questState: questStateByItemId.get(item.id),
				},
			]),
		);

		for (const questState of questStateByItemId.values()) {
			if (questState.requiredCount <= 0 && questState.requiredFirCount <= 0) continue;
			const existing = merged.get(questState.itemId);
			if (existing) {
				merged.set(questState.itemId, {
					...existing,
					count: existing.count + questState.requiredCount,
					firCount: existing.firCount + questState.requiredFirCount,
					questCount: questState.requiredCount,
					questFirCount: questState.requiredFirCount,
					isQuest: questState.requiredCount > 0,
					questState,
				});
			} else {
				merged.set(questState.itemId, {
					id: questState.itemId,
					count: questState.requiredCount,
					firCount: questState.requiredFirCount,
					isTool: false,
					isHideout: false,
					isQuest: questState.requiredCount > 0,
					hideoutCount: 0,
					hideoutFirCount: 0,
					questCount: questState.requiredCount,
					questFirCount: questState.requiredFirCount,
					details: allItemDetails[questState.itemId],
					questState,
				});
			}
		}

		return Array.from(merged.values()).map((item) => ({
			...item,
			details: allItemDetails[item.id],
			questState: item.questState ?? questStateByItemId.get(item.id),
		}));
	}, [allItemDetails, pooledHideoutItems, questStateByItemId]);

	const getItemSortValues = (item: DisplayItem) => ({
		...itemChecklistSortValues(item.details, item.count, item.firCount, itemCounts[item.id]),
		questState: item.questState,
	});
	const compareDisplayItems = (a: DisplayItem, b: DisplayItem) =>
		compareChecklistEntries(getItemSortValues(a), getItemSortValues(b), sort);
	const getEntrySortValues = (entry: DisplayEntry): ChecklistSortValues =>
		entry.type === "item"
			? getItemSortValues(entry.item)
			: {
					id: entry.key,
					groupOrder: activeQuestGroups.indexOf(entry.group),
					name: entry.group.questName,
					unitValue: null,
					totalValue: null,
					quantity: entry.group.requiredCount,
					fir: entry.group.requiredFirCount,
				};

	const finalizeDisplayItems = (
		itemsToDisplay: Array<MergedItem & { details?: ItemSummary; questState?: DerivedQuestItemState }>,
	): DisplayItem[] => {
		let finalItems = itemsToDisplay.filter((item): item is DisplayItem => !!item.details);

		if (showFirOnly) {
			finalItems = finalItems.filter((item) => (item.firCount || 0) > 0);
		}

		if (hideCheap) {
			finalItems = finalItems.filter((item) => {
				if ((item.firCount || 0) > 0) return true;
				const norm = item.details.normalizedName;
				if (norm === "roubles" || norm === "dollars" || norm === "euros") return true;
				const marketPrice = item.details.marketPrice;
				if (!marketPrice) return true;
				const unitPrice = getFleaPrice(marketPrice);
				if (unitPrice == null) return true;
				return unitPrice >= cheapPriceThreshold;
			});
		}

		finalItems.sort(compareDisplayItems);
		return finalItems;
	};

	const buildVisibleItems = (includeHideout: boolean, questSlice: QuestSlice, requirePinnedQuest = false) =>
		finalizeDisplayItems(
			mergedPool
				.map((item) => {
					const pinnedQuestCount = item.questState?.pinnedRequiredCount ?? 0;
					const pinnedQuestFirCount = item.questState?.pinnedRequiredFirCount ?? 0;
					const visibleQuestCount =
						questSlice === "none"
							? 0
							: questSlice === "pinned"
								? pinnedQuestCount
								: questSlice === "unpinned"
									? Math.max(item.questCount - pinnedQuestCount, 0)
									: item.questCount;
					const visibleQuestFirCount =
						questSlice === "none"
							? 0
							: questSlice === "pinned"
								? pinnedQuestFirCount
								: questSlice === "unpinned"
									? Math.max(item.questFirCount - pinnedQuestFirCount, 0)
									: item.questFirCount;
					const hideoutCount = includeHideout ? item.hideoutCount : 0;
					const hideoutFirCount = includeHideout ? item.hideoutFirCount : 0;
					const count = hideoutCount + visibleQuestCount;
					const firCount = hideoutFirCount + visibleQuestFirCount;

					return {
						...item,
						count,
						firCount,
						isHideout: includeHideout && item.isHideout,
						isQuest: visibleQuestCount > 0,
					};
				})
				.filter((item) => !requirePinnedQuest || (item.questState?.pinnedRequiredCount ?? 0) > 0)
				.filter((item) => item.count > 0),
		);

	const visibleQuestGroups = useMemo(() => {
		let groups = activeQuestGroups;
		if (itemSourceFilter === "hideout") groups = [];
		if (itemShowPinnedQuestOnly) groups = groups.filter((group) => group.isPinnedOverride);
		if (showFirOnly) groups = groups.filter((group) => group.requiredFirCount > 0);
		return groups;
	}, [activeQuestGroups, itemShowPinnedQuestOnly, itemSourceFilter, showFirOnly]);

	const sourceItems =
		itemSourceFilter === "hideout"
			? buildVisibleItems(true, "pinned", itemShowPinnedQuestOnly)
			: itemSourceFilter === "quest"
				? buildVisibleItems(false, itemShowPinnedQuestOnly ? "pinned" : "all", itemShowPinnedQuestOnly)
				: buildVisibleItems(true, itemShowPinnedQuestOnly ? "pinned" : "all", itemShowPinnedQuestOnly);

	return { sourceItems, visibleQuestGroups, itemSourceFilter, getEntrySortValues, itemsSize, useCategorization };
}

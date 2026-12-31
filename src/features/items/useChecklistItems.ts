"use client";

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useUserStore } from "@/lib/stores/useUserStore";
import type { SaveReason } from "./demand/item-demand-model";
import { checklistRequirements } from "./checklist-requirements";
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

export type DisplayItem = {
	id: string;
	count: number;
	firCount: number;
	reasons: SaveReason[];
	isHideout: boolean;
	isQuest: boolean;

	details: ItemSummary;
	questState?: DerivedQuestItemState;
};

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

	// The specific-item index already excludes any-of objectives.
	const questStateByItemId = useMemo(
		() => new Map(activeQuestStates.map((state) => [state.itemId, state])),
		[activeQuestStates],
	);

	const requirements = useMemo(
		() =>
			checklistRequirements(
				{
					stations,
					stationLevels,
					hiddenStations,
					showHidden,
					viewMode: checklistViewMode,
					completedRequirements,
					goalCaps,
				},
				activeQuestStates,
				itemSourceFilter,
				itemShowPinnedQuestOnly,
			),
		[
			stations,
			stationLevels,
			hiddenStations,
			showHidden,
			checklistViewMode,
			completedRequirements,
			goalCaps,
			activeQuestStates,
			itemSourceFilter,
			itemShowPinnedQuestOnly,
		],
	);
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

	const sourceItems: DisplayItem[] = [];
	for (const [id, reasons] of requirements) {
		const details = itemById[id];
		if (!details) continue;
		const firCount = reasons.reduce((total, r) => total + r.firCount, 0);
		if (showFirOnly && !firCount) continue;
		if (hideCheap && !firCount && !["roubles", "dollars", "euros"].includes(details.normalizedName)) {
			const price = getFleaPrice(details.marketPrice);
			if (price != null && price < cheapPriceThreshold) continue;
		}
		sourceItems.push({
			id,
			details,
			reasons,
			firCount,
			count: reasons.reduce((total, r) => total + r.count, 0),
			isHideout: reasons.some((r) => r.kind === "hideout"),
			isQuest: reasons.some((r) => r.kind === "quest"),
			questState: questStateByItemId.get(id),
		});
	}
	sourceItems.sort(compareDisplayItems);

	const visibleQuestGroups = useMemo(() => {
		let groups = activeQuestGroups;
		if (itemSourceFilter === "hideout") groups = [];
		if (itemShowPinnedQuestOnly) groups = groups.filter((group) => group.isPinnedOverride);
		if (showFirOnly) groups = groups.filter((group) => group.requiredFirCount > 0);
		return groups;
	}, [activeQuestGroups, itemShowPinnedQuestOnly, itemSourceFilter, showFirOnly]);

	return { sourceItems, visibleQuestGroups, itemSourceFilter, getEntrySortValues, itemsSize, useCategorization };
}

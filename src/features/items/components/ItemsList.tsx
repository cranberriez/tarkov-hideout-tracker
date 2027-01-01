"use client";

import { ItemLink } from "@/components/entities/item-link";
import { ClearSearchAndFilters } from "@/components/ui/active-filters";
import { useActiveItemFilters } from "../useActiveItemFilters";
import { lazy, Suspense, useMemo, useState } from "react";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { QuestDetailDrawer } from "@/features/quests/workspace/QuestDetailDrawer";
import { ItemRow } from "./ItemRow";
import { ItemAnyOfGroupCard } from "./ItemAnyOfGroupCard";
import type { ItemSummary } from "@/types/items";
import type { DerivedQuestAnyOfGroup } from "@/lib/quests/quest-item-index";
import { buildChecklistSearchIds, findOutsideFilterMatches, matchesChecklistSearch } from "../checklist-search";
import { compareChecklistEntries } from "../checklist-sort";
import { useChecklistItems, type ChecklistInput, type DisplayEntry, type DisplayItem } from "../useChecklistItems";
import { ITEM_GROUPS, itemGroup } from "@/lib/data/item-groups";

const ChecklistQuestDetails = lazy(() => import("./ChecklistQuestDetails"));

/** Jewelry leaf category; split out of Barter so high-value items get their own section. */
const VALUABLES_CATEGORY_ID = "57864a3d24597754843f8721";
const CATEGORY_SECTIONS = ITEM_GROUPS.flatMap((group) =>
	group.key === "barter" ? [{ key: "valuables", label: "Valuables" }, group] : [group],
);

function categorySection(item: ItemSummary): string {
	if ((item.categoryId ?? item.category?.id) === VALUABLES_CATEGORY_ID) return "valuables";
	return itemGroup(item);
}

interface ItemsListProps extends ChecklistInput {
	mode: TarkovJsonGameMode;
	searchQuery: string;
	onSearchQueryChange: (value: string) => void;
}

export function ItemsList({
	mode,
	onSearchQueryChange,
	sort,
	searchQuery,
	stations,
	itemById,
	questItemIndex,
	questAnyOfGroups,
	questAvailabilityQuests,
}: ItemsListProps) {
	const { filters, clearSearchAndFilters } = useActiveItemFilters(searchQuery, onSearchQueryChange);
	const [questId, setQuestId] = useState<string | null>(null);

	const { sourceItems, visibleQuestGroups, itemSourceFilter, getEntrySortValues, itemsSize, useCategorization } =
		useChecklistItems({ sort, stations, itemById, questItemIndex, questAnyOfGroups, questAvailabilityQuests });
	const searchIds = useMemo(
		() => buildChecklistSearchIds(stations, questItemIndex, questAnyOfGroups, itemSourceFilter),
		[stations, questItemIndex, questAnyOfGroups, itemSourceFilter],
	);
	const searching = searchQuery.trim().length > 0;
	const matchingItems = searching
		? sourceItems.filter((item) => matchesChecklistSearch(item.details, searchQuery))
		: sourceItems;
	const matchingGroups = searching
		? visibleQuestGroups.filter((group) =>
				group.itemIds.some((id) => matchesChecklistSearch(itemById[id], searchQuery)),
			)
		: visibleQuestGroups;
	const outsideMatches = findOutsideFilterMatches({
		query: searchQuery,
		sourceIds: searchIds,
		visibleIds: new Set([
			...sourceItems.map((item) => item.id),
			...visibleQuestGroups.flatMap((group) => group.itemIds),
		]),
		itemById,
	});

	const gridClassesBySize: Record<string, string> = {
		Icon: "grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8",
		Compact: "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
		Expanded: "grid-cols-1 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6",
	};
	const gridClasses = gridClassesBySize[itemsSize] ?? gridClassesBySize.Expanded;

	const renderMixedGrid = (itemsToRender: DisplayItem[], groupsToRender: DerivedQuestAnyOfGroup[]) => {
		const entries: DisplayEntry[] = [
			...groupsToRender.map((group) => ({ type: "group", key: group.groupId, group }) as const),
			...itemsToRender.map((item) => ({ type: "item", key: item.id, item }) as const),
		];

		entries.sort((a, b) => compareChecklistEntries(getEntrySortValues(a), getEntrySortValues(b), sort));

		return (
			<div className={`grid gap-2 ${gridClasses}`}>
				{entries.map((entry) => {
					if (entry.type === "group") {
						return (
							<ItemAnyOfGroupCard
								key={entry.key}
								group={entry.group}
								items={entry.group.itemIds
									.map((itemId) => itemById[itemId])
									.filter((item): item is ItemSummary => !!item)}
								size={itemsSize}
								onOpenQuest={setQuestId}
							/>
						);
					}

					const { id, count, firCount, isHideout, isQuest, details } = entry.item;
					return (
						<ItemRow
							key={id}
							item={details}
							count={count}
							firCount={firCount}
							size={itemsSize}
							isHideout={isHideout}
							isQuest={isQuest}
						/>
					);
				})}
			</div>
		);
	};

	const renderItems = (itemsToRender: DisplayItem[], groupsToRender: DerivedQuestAnyOfGroup[]) => {
		if (!useCategorization) {
			return renderMixedGrid(itemsToRender, groupsToRender);
		}

		const categoryGroups: Record<string, DisplayItem[]> = {};
		for (const item of itemsToRender) {
			const section = categorySection(item.details);
			(categoryGroups[section] ??= []).push(item);
		}
		const sections = CATEGORY_SECTIONS.filter((section) => categoryGroups[section.key]);

		return (
			<div className="space-y-8">
				{groupsToRender.length > 0 && (
					<div>
						<h2 className="mb-4 border-b border-highlight/10 pb-2 text-xl font-bold text-brand">
							Quest Groups{" "}
							<span className="ml-2 text-sm font-normal text-subtle-foreground">({groupsToRender.length})</span>
						</h2>
						{renderMixedGrid([], groupsToRender)}
					</div>
				)}
				{sections.map(({ key, label }) => (
					<div key={key}>
						<h2 className="mb-4 border-b border-highlight/10 pb-2 text-xl font-bold text-brand">
							{label}{" "}
							<span className="ml-2 text-sm font-normal text-subtle-foreground">({categoryGroups[key].length})</span>
						</h2>
						<div className={`grid gap-4 ${gridClasses}`}>
							{categoryGroups[key].map(({ id, count, firCount, isHideout, isQuest, details }) => (
								<ItemRow
									key={id}
									item={details}
									count={count}
									firCount={firCount}
									size={itemsSize}
									isHideout={isHideout}
									isQuest={isQuest}
								/>
							))}
						</div>
					</div>
				))}
			</div>
		);
	};

	if (!questId && !searching && sourceItems.length === 0 && visibleQuestGroups.length === 0) {
		return (
			<div className="py-20 text-center text-subtle-foreground">
				<div className="mb-2 text-xl">No items needed!</div>
				<div className="text-sm">
					You might have maxed out your hideout, completed your visible quests, or filtered everything out.
				</div>
				{filters.length > 0 && <ClearSearchAndFilters onClick={clearSearchAndFilters} />}
			</div>
		);
	}

	return (
		<div className="space-y-8">
			{questId && (
				<QuestDetailDrawer onClose={() => setQuestId(null)}>
					<Suspense fallback={<p role="status" className="p-5 text-sm text-muted-foreground">Loading quest…</p>}>
						<ChecklistQuestDetails mode={mode} questId={questId} />
					</Suspense>
				</QuestDetailDrawer>
			)}
			{searching && (
				<p role="status" className="text-sm text-muted-foreground">
					{matchingItems.length + matchingGroups.length} visible matches &middot; {outsideMatches.items.length} outside
					current filters
				</p>
			)}
			{matchingItems.length + matchingGroups.length > 0 ? (
				renderItems(matchingItems, matchingGroups)
			) : (
				<div className="py-8 text-center text-muted-foreground">
					<p>No matching items in the current filtered list.</p>
					<ClearSearchAndFilters onClick={clearSearchAndFilters} />
				</div>
			)}
			{outsideMatches.items.length > 0 && (
				<section aria-labelledby="outside-filter-results">
					<h2 id="outside-filter-results" className="text-xl font-bold text-brand">
						Outside current filters
					</h2>
					<p className="mb-4 mt-1 text-sm text-muted-foreground">
						Matches from the full {itemSourceFilter === "all" ? "hideout and quest" : itemSourceFilter} checklist,
						including past and future requirements. Open an item for details.
					</p>
					<div className={`grid gap-2 ${gridClasses}`}>
						{outsideMatches.items.map((item) => (
							<ItemLink
								key={item.id}
								item={item}
								className="rounded-md border border-highlight/10 bg-shadow/20 p-3 text-left text-sm text-foreground hover:border-brand/50 focus-visible:outline-2 focus-visible:outline-brand"
							>
								<span className="block font-medium">{item.name}</span>
								{item.shortName && <span className="text-xs text-subtle-foreground">{item.shortName}</span>}
							</ItemLink>
						))}
					</div>
				</section>
			)}
			{outsideMatches.missingIds.length > 0 && (
				<details className="text-sm text-warning">
					<summary>Search is incomplete: {outsideMatches.missingIds.length} checklist items have no item data.</summary>
					<p className="mt-2 break-all text-xs">Missing IDs: {outsideMatches.missingIds.join(", ")}</p>
				</details>
			)}
		</div>
	);
}

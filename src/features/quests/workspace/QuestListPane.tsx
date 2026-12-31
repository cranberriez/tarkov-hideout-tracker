"use client";

import { useMemo, useState } from "react";
import { GroupedQuestRows } from "./GroupedQuestRows";
import { buildSortedQuestListModel } from "./quest-list-model";
import { QuestHub } from "./QuestHub";
import { QuestFilterSummary } from "./QuestFilterBar";
import { ChevronDown, Layers, List, Rows3 } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuTrigger,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { QuestHistoryList } from "./QuestHistoryList";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { useQuestGroupCollapse } from "./useQuestGroupCollapse";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

function QuestGroupingMenu() {
	const {
		groupByMap,
		groupByTrader,
		groupByLoyaltyLevel,
		setGroupByMap,
		setGroupByTrader,
		setGroupByLoyaltyLevel,
		selectedTraderIds,
	} = useQuestWorkspace();
	const singleTrader = selectedTraderIds.size === 1;
	const options = [
		{
			label: "Map",
			enabled: groupByMap,
			toggle: setGroupByMap,
			description: "Separate destinations first. Quests spanning several maps share a section.",
		},
		{
			label: "Trader",
			enabled: groupByTrader,
			toggle: setGroupByTrader,
			description: singleTrader
				? "Trader headings are hidden while you filter to one trader."
				: "Keep each trader’s quests together.",
		},
		{
			label: "Loyalty level",
			enabled: groupByLoyaltyLevel,
			toggle: setGroupByLoyaltyLevel,
			description: "Split each group by required trader level, with Essential quests together.",
		},
	];
	const order = options
		.filter((option) => option.enabled && !(option.label === "Trader" && singleTrader))
		.map((option) => option.label);
	const summary = order.join(" › ") || "None";
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label={"Group by " + summary}
					className="flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded px-1.5 text-muted-foreground hover:bg-highlight/5 hover:text-foreground data-[state=open]:bg-highlight/5"
				>
					<Layers size={14} />
					<span>Group by</span>
					<span className="hidden font-medium text-foreground @min-[760px]:inline">{summary}</span>
					<ChevronDown size={12} />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				collisionPadding={8}
				className="w-72 max-w-[calc(100vw-1rem)] border-highlight/15 bg-[var(--card-bg)] text-foreground"
			>
				<DropdownMenuLabel className="px-3 text-xs text-muted-foreground">Group by · {summary}</DropdownMenuLabel>
				{options.map(({ label, enabled, toggle, description }) => (
					<DropdownMenuCheckboxItem
						key={label}
						checked={enabled}
						onCheckedChange={toggle}
						onSelect={(event) => event.preventDefault()}
						className="cursor-pointer items-start py-2 focus:bg-highlight/5 focus:text-foreground data-[state=checked]:text-brand [&>span:first-child]:top-2.5"
					>
						<span className="flex flex-col gap-0.5">
							<span className="text-sm font-medium">{label}</span>
							<span className="text-xs leading-4 text-muted-foreground">{description}</span>
						</span>
					</DropdownMenuCheckboxItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

export function QuestListPane() {
	const {
		filteredQuests,
		questDataIndex,
		selectedQuestId,
		highlightedQuestId,
		listMode,
		groupByMap,
		quests,
		selectedTraderIds,
		groupByTrader,
		groupByLoyaltyLevel,
		sortMode,
		statusByQuestId,
	} = useQuestWorkspace();
	const { collapsedGroupIds, toggleGroup } = useQuestGroupCollapse();
	const showTraderGroups = groupByTrader && selectedTraderIds.size !== 1;
	const model = useMemo(
		() =>
			buildSortedQuestListModel({
				quests: filteredQuests,
				allQuests: quests,
				statusByQuestId,
				groupByMap,
				groupByTrader: showTraderGroups,
				groupByLoyaltyLevel,
				sortMode,
				questOrderById: questDataIndex.questOrderById,
				unlockImpactById: questDataIndex.unlockImpactById,
			}),
		[
			filteredQuests,
			groupByMap,
			groupByLoyaltyLevel,
			questDataIndex.questOrderById,
			questDataIndex.unlockImpactById,
			quests,
			showTraderGroups,
			sortMode,
			statusByQuestId,
		],
	);

	const [compact, setCompact] = useState(true);
	if (listMode === "maps" || listMode === "events" || listMode === "lines")
		return <QuestHub key={listMode} view={listMode} />;
	if (listMode === "history") return <QuestHistoryList />;

	return (
		<>
			<div className="flex h-10 shrink-0 items-center gap-1 border-b border-highlight/10 bg-[var(--card-bg)] px-2 text-xs text-subtle-foreground @min-[600px]:gap-2 @min-[600px]:px-3">
				<span className="shrink-0 font-medium tabular-nums text-foreground">
					{model.questCount} {model.questCount === 1 ? "quest" : "quests"}
				</span>
				<QuestFilterSummary />
				<QuestGroupingMenu />
				<span aria-hidden="true" className="h-4 w-px shrink-0 bg-highlight/15" />
				<button
					type="button"
					title={compact ? "Expand quests" : "Condense quests"}
					aria-label={compact ? "Expand" : "Condense"}
					className="flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded px-1.5 text-muted-foreground hover:bg-highlight/5 hover:text-foreground"
					onClick={() => setCompact(!compact)}
				>
					{compact ? <Rows3 size={14} /> : <List size={14} />}
					<span className="hidden @min-[520px]:inline">{compact ? "Expand" : "Condense"}</span>
				</button>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto scroll-smooth bg-[var(--background)]">
				<GroupedQuestRows
					compact={compact}
					model={model}
					collapsedGroupIds={collapsedGroupIds}
					onToggleGroup={toggleGroup}
					selectedQuestId={selectedQuestId}
					highlightedQuestId={highlightedQuestId}
				/>
				{model.questCount === 0 && (
					<div className="border-b border-dashed border-highlight/10 px-5 py-14 text-center text-sm text-subtle-foreground">
						No quests match these filters.
					</div>
				)}
				<QuestMobileMenuSpacer />
			</div>
		</>
	);
}

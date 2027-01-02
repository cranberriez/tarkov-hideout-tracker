"use client";

import { useLayoutEffect, useRef, useState } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Check,
	CircleDot,
	Settings,
	X,
	Map,
	SlidersHorizontal,
	ArrowDownWideNarrow,
	Users,
	type LucideIcon,
} from "lucide-react";
import { Tooltip } from "@/components/ui/floating-preview";
import { cn } from "@/lib/utils";
import { FilterGroupTitle, FilterOptionRow, FilterSwitchRow } from "@/components/ui/filter-bar";
import { useUserStore } from "@/lib/stores/useUserStore";
import { GAME_MODE_CONFIG } from "@/lib/game-mode";
import { hasLoyaltyControl, orderTraders, TraderLoyaltyControl } from "@/components/entities/trader-loyalty";
import { QuestMapAccess } from "./QuestMapAccess";
import { orderQuestMaps, getQuestMapGroupsForQuest } from "../quest-map-groups";
import { useQuestWorkspace, type QuestFilterSection } from "./QuestWorkspaceContext";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { getQuestObjectiveCategories, OBJECTIVE_CATEGORY_LABELS, STATUS_OPTIONS } from "./quest-workspace-utils";

function FilterTrigger({
	expanded,
	section,
	label,
	icon: Icon,
	modified = false,
}: {
	expanded: boolean;
	section: NonNullable<QuestFilterSection>;
	label: string;
	icon: LucideIcon;
	modified?: boolean;
}) {
	const { openFilter, setOpenFilter } = useQuestWorkspace();
	const open = openFilter === section;
	return (
		<Tooltip content={label} placement="right">
			{(props) => (
				<button
					{...props}
					type="button"
					aria-label={label}
					aria-expanded={open}
					onClick={() => setOpenFilter(open ? null : section)}
					className={cn(
						expanded ? "w-full justify-start px-3 gap-3 text-xs" : "w-9 justify-center",
						"relative flex h-9 shrink-0 cursor-pointer items-center rounded-md text-muted-foreground transition-colors hover:bg-highlight/5 hover:text-foreground focus-visible:outline-brand aria-expanded:bg-brand/10 aria-expanded:text-brand",
					)}
				>
					<Icon size={17} aria-hidden="true" />
					{expanded && <span className="min-w-0 truncate">{label}</span>}
					{modified && <span aria-hidden="true" className="absolute right-1 top-1 size-1.5 rounded-full bg-brand" />}
				</button>
			)}
		</Tooltip>
	);
}

export function QuestFilterSummary() {
	const available = useRef<HTMLDivElement>(null);
	const row = useRef<HTMLDivElement>(null);
	const [collapsed, setCollapsed] = useState(false);
	useLayoutEffect(() => {
		const container = available.current!;
		const chips = row.current!;
		const measure = () => setCollapsed(chips.offsetWidth > container.clientWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(container);
		observer.observe(chips);
		return () => observer.disconnect();
	}, []);
	const {
		selectedTraderIds,
		traders,
		maps,
		selectedMapKeys,
		selectedStatuses,
		lockedFilters: locked,
		selectedObjectiveCategories,
		filterByTraderRequirements,
		showHiddenQuests,
		showPinnedOnly,
		setShowPinnedOnly,
		sortMode,
		setOpenFilter,
	} = useQuestWorkspace();
	const statuses = STATUS_OPTIONS.filter((o) => selectedStatuses.has(o.id)).map((o) => o.label);
	const reasons = [
		locked.showPlayerLevel && (locked.playerLevelUpcomingOnly ? "Level +" + locked.playerLevelLookahead : "Level"),
		locked.showTaskCount && (locked.taskCountUpcomingOnly ? "Next task count" : "Task count"),
		locked.showPrerequisite &&
			(locked.prerequisiteUpcomingOnly ? "Prerequisites ≤ " + locked.prerequisiteLookahead : "Prerequisites"),
		locked.showFaction && "Faction",
	].filter(Boolean);
	const summaries = (
		[
			["status", statuses.length === STATUS_OPTIONS.length ? "All states" : statuses.join(", ") || "No states"],
			[
				"status",
				selectedStatuses.has("locked") &&
					!locked.showAll &&
					"Locked gates · " + (reasons.join(", ") || "Other gates only"),
			],
			[
				"traders",
				traders
					.filter((t) => selectedTraderIds.has(t.id))
					.map((t) => t.name)
					.join(", "),
			],
			[
				"maps",
				maps
					.filter((m) => selectedMapKeys.has(m.key))
					.map((m) => m.name)
					.join(", "),
			],
			["filters", [...selectedObjectiveCategories].map((c) => OBJECTIVE_CATEGORY_LABELS[c]).join(", ")],
			["filters", filterByTraderRequirements && "Reputation"],
			["filters", showHiddenQuests && "Include hidden"],
			["sort", SORT_OPTIONS.find((o) => o.id === sortMode)?.label],
		] as const
	).filter(([, text]) => Boolean(text));
	const count = summaries.filter(([section]) => section !== "sort").length + Number(showPinnedOnly);
	const labels = [...(showPinnedOnly ? ["Pinned only"] : []), ...summaries.map(([, text]) => text)];
	return (
		<div
			aria-label="Applied quest filters"
			role="group"
			ref={available}
			className="relative flex min-w-0 flex-1 items-center overflow-clip whitespace-nowrap text-[11px] text-muted-foreground"
		>
			{collapsed && (
				<DropdownMenu>
					<DropdownMenuTrigger
						title={labels.join(" · ")}
						className="flex min-w-0 items-center gap-1 rounded bg-highlight/5 px-2 py-0.5 hover:bg-highlight/10 hover:text-brand focus-visible:outline-brand focus-visible:-outline-offset-1"
					>
						<SlidersHorizontal size={12} aria-hidden="true" />
						<span className="truncate">
							{count} {count === 1 ? "filter" : "filters"}
						</span>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="start" collisionPadding={8} className="max-w-[min(20rem,calc(100vw-1rem))]">
						{showPinnedOnly && (
							<DropdownMenuItem onSelect={() => setShowPinnedOnly(false)}>
								Pinned only <X size={12} />
							</DropdownMenuItem>
						)}
						{summaries.map(([section, text]) => (
							<DropdownMenuItem
								key={section + text}
								onSelect={() => setOpenFilter(section)}
								className="cursor-pointer text-xs"
							>
								{section === "sort" ? `Sort by ${text}` : text}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{/* Keep the natural width measurable when the list pane or the selected filters change. */}
			<div ref={row} className={cn("flex w-max shrink-0 items-center gap-1", collapsed && "invisible absolute")}>
				{showPinnedOnly && <span className="px-1 text-brand">Pinned only</span>}
				{summaries.map(([section, text]) => (
					<button
						key={section + text}
						type="button"
						onClick={() => setOpenFilter(section)}
						className="shrink-0 rounded bg-highlight/5 px-2 py-0.5 text-left hover:bg-highlight/10 hover:text-brand"
					>
						{text}
					</button>
				))}
			</div>
		</div>
	);
}

function AnyRow({ active, onClick, count }: { active: boolean; onClick: () => void; count: number }) {
	return (
		<FilterOptionRow
			selected={active}
			onClick={onClick}
			label="Any"
			count={count}
			description="Do not limit this filter"
		/>
	);
}

export function QuestFilterBar({ expanded }: { expanded: boolean }) {
	const {
		maps,
		selectedMapKeys,
		selectedStatuses,
		selectedObjectiveCategories,
		showHiddenQuests,
		filterByTraderRequirements,
		sortMode,
	} = useQuestWorkspace();
	const mapNames = maps.filter((map) => selectedMapKeys.has(map.key)).map((map) => map.name);
	const statuses = STATUS_OPTIONS.filter((option) => selectedStatuses.has(option.id)).map((option) => option.label);
	return (
		<div className="flex shrink-0 flex-col items-center px-1 py-1">
			<FilterTrigger
				expanded={expanded}
				section="filters"
				icon={SlidersHorizontal}
				label="Filters & grouping"
				modified={showHiddenQuests || !filterByTraderRequirements || selectedObjectiveCategories.size > 0}
			/>
			<FilterTrigger
				expanded={expanded}
				section="maps"
				icon={Map}
				label={"Map · " + (mapNames.join(", ") || "Any map")}
				modified={mapNames.length > 0}
			/>
			<FilterTrigger
				expanded={expanded}
				section="sort"
				icon={ArrowDownWideNarrow}
				label={"Sort · " + SORT_OPTIONS.find((option) => option.id === sortMode)?.label}
				modified={sortMode !== "unlockOrder"}
			/>
			<FilterTrigger
				expanded={expanded}
				section="status"
				icon={CircleDot}
				label={"Status · " + (statuses.length === STATUS_OPTIONS.length ? "All states" : statuses.join(", ") || "None")}
				modified={statuses.length !== 1 || !selectedStatuses.has("active")}
			/>
		</div>
	);
}

export function QuestTraderBar({ expanded }: { expanded: boolean }) {
	const { traders, selectedTraderIds, clearTraders, toggleTrader, setOpenFilter } = useQuestWorkspace();
	return (
		<QuestTraderFilters
			expanded={expanded}
			traders={traders}
			selectedTraderIds={selectedTraderIds}
			clearTraders={() => {
				clearTraders();
				setOpenFilter(null);
			}}
			toggleTrader={(id) => {
				toggleTrader(id);
				setOpenFilter(null);
			}}
		>
			<FilterTrigger expanded={expanded} section="traders" label="Traders & loyalty" icon={Settings} />
		</QuestTraderFilters>
	);
}

export function QuestTraderFilters({
	expanded,
	traders,
	selectedTraderIds,
	clearTraders,
	toggleTrader,
	children,
}: {
	expanded: boolean;
	traders: ReturnType<typeof useQuestWorkspace>["traders"];
	selectedTraderIds: ReadonlySet<string>;
	clearTraders: () => void;
	toggleTrader: (id: string) => void;
	children?: React.ReactNode;
}) {
	const allSelected = selectedTraderIds.size === 0;
	const buttonClass = cn(
		expanded ? "w-full gap-3 rounded-md px-1.5 text-xs" : "w-9 justify-center rounded-full",
		"group relative flex h-9 shrink-0 cursor-pointer items-center text-muted-foreground transition-colors hover:bg-highlight/5 hover:text-foreground focus-visible:outline-brand aria-pressed:bg-brand/10 aria-pressed:text-brand",
	);
	return (
		<div className="flex flex-col items-center gap-0.5 px-1 py-1">
			<Tooltip content="All traders" placement="right">
				{(props) => (
					<button
						{...props}
						type="button"
						aria-label="Show quests from all traders"
						aria-pressed={allSelected}
						className={buttonClass}
						onClick={clearTraders}
					>
						<Users size={17} className={expanded ? "mx-2" : undefined} />
						{expanded && "All traders"}
					</button>
				)}
			</Tooltip>
			{orderTraders(traders).map((trader) => {
				const selected = selectedTraderIds.has(trader.id);
				const image = trader.image4xLink ?? trader.imageLink;
				return (
					<Tooltip key={trader.id} content={trader.name} placement="right">
						{(props) => (
							<button
								{...props}
								type="button"
								aria-pressed={selected}
								aria-label={"Show " + trader.name + " quests"}
								className={buttonClass}
								onClick={() => toggleTrader(trader.id)}
							>
								{image ? (
									<img
										src={image}
										alt=""
										className={cn(
											"size-8 rounded-full object-cover transition-opacity group-hover:opacity-100",
											!selected && !allSelected && "opacity-55",
										)}
									/>
								) : (
									<CircleDot size={16} />
								)}
								{expanded && trader.name}
								{selected && (
									<span
										className={cn(
											expanded ? "ml-auto mr-2" : "absolute bottom-0 right-0",
											"flex size-3.5 items-center justify-center rounded-full bg-brand text-inverse",
										)}
									>
										<Check size={10} strokeWidth={3} />
									</span>
								)}
							</button>
						)}
					</Tooltip>
				);
			})}
			{children}
		</div>
	);
}

function TraderSelectionRow({
	trader,
	selected,
	count,
	onSelect,
}: {
	trader: ReturnType<typeof useQuestWorkspace>["traders"][number];
	selected: boolean;
	count: number;
	onSelect: () => void;
}) {
	const traderImage = trader.image4xLink ?? trader.imageLink;

	return (
		<div className={cn("flex min-h-14 border-b border-highlight/8", selected && "bg-brand/8")}>
			<button
				type="button"
				aria-pressed={selected}
				onClick={onSelect}
				className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-highlight/5"
			>
				{traderImage ? (
					<img src={traderImage} alt="" className="h-8 w-8 rounded-full object-cover grayscale-[20%]" />
				) : (
					<span className="flex h-8 w-8 items-center justify-center rounded-full bg-highlight/5 text-subtle-foreground">
						<CircleDot size={14} />
					</span>
				)}
				<span className="min-w-0 flex-1 truncate text-sm text-foreground">{trader.name}</span>
				<span className="font-mono text-xs text-subtle-foreground">{count}</span>
				<span
					className={cn(
						"flex h-4 w-4 items-center justify-center border",
						selected ? "border-brand bg-brand text-inverse" : "border-highlight/15",
					)}
				>
					{selected && <Check size={11} strokeWidth={3} />}
				</span>
			</button>
			{hasLoyaltyControl(trader) && (
				<TraderLoyaltyControl trader={trader} className="border-l border-highlight/8 px-2" />
			)}
		</div>
	);
}

export function QuestFilterSelectionPane({ section }: { section: Exclude<QuestFilterSection, null> }) {
	const {
		quests,
		traders,
		maps,
		mapAccess,
		objectiveCategories,
		selectedTraderIds,
		filterByTraderRequirements,
		selectedMapKeys,
		selectedStatuses,
		lockedFilters,
		selectedObjectiveCategories,
		toggleTrader,
		clearTraders,
		setFilterByTraderRequirements,
		toggleMap,
		clearMaps,
		toggleStatus,
		setLockedFilters,
		toggleObjectiveCategory,
		clearObjectiveCategories,
		statusByQuestId,
		setOpenFilter,
		groupByTrader,
		groupByMap,
		setGroupByMap,
		groupByLoyaltyLevel,
		sortMode,
		showHiddenQuests,
		setGroupByTrader,
		setGroupByLoyaltyLevel,
		setSortMode,
		setShowHiddenQuests,
	} = useQuestWorkspace();
	const gameMode = useUserStore((state) => state.gameMode);
	const titles = {
		traders: "Select traders",
		maps: "Select maps",
		status: "Select quest status",
		filters: "Quest filters",
		sort: "Sort quests",
	};
	const orderedTraders = orderTraders(traders);
	const orderedMaps = orderQuestMaps(maps);

	return (
		<div className="min-h-0 flex-1 overflow-y-auto bg-[var(--background)]">
			<div className="sticky top-0 z-10 flex h-10 items-center justify-between border-b border-highlight/10 bg-[var(--card-bg)] px-3">
				<span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-subtle-foreground">
					{titles[section]}
				</span>
				{section === "maps" && <QuestMapAccess maps={orderedMaps} access={mapAccess} />}
				<button
					type="button"
					onClick={() => setOpenFilter(null)}
					className="flex h-7 cursor-pointer items-center gap-1.5 px-2 text-xs text-subtle-foreground transition-colors hover:bg-highlight/5 hover:text-foreground"
				>
					<X size={13} /> Done
				</button>
			</div>
			<div>
				{section === "traders" && (
					<>
						<AnyRow active={selectedTraderIds.size === 0} onClick={clearTraders} count={quests.length} />
						{orderedTraders.map((trader) => (
							<TraderSelectionRow
								key={trader.id}
								trader={trader}
								selected={selectedTraderIds.has(trader.id)}
								onSelect={() => toggleTrader(trader.id)}
								count={quests.filter((quest) => quest.trader.id === trader.id).length}
							/>
						))}
						{!GAME_MODE_CONFIG[gameMode].hasLightkeeper && (
							<p className="border-b border-warning/10 bg-warning/[0.035] px-3 py-2.5 text-[10px] leading-relaxed text-warning/55">
								Lightkeeper is inaccessible in the {GAME_MODE_CONFIG[gameMode].label} profile.
							</p>
						)}
					</>
				)}
				{section === "maps" && (
					<>
						<AnyRow active={selectedMapKeys.size === 0} onClick={clearMaps} count={quests.length} />
						{orderedMaps.map((map) => (
							<FilterOptionRow
								key={map.key}
								selected={selectedMapKeys.has(map.key)}
								onClick={() => toggleMap(map.key)}
								disabled={mapAccess.blocked.has(map.key) && !selectedMapKeys.has(map.key)}
								label={
									<>
										{map.name}{" "}
										{mapAccess.blocked.has(map.key) && <span className="ml-1 text-xs text-danger">No access</span>}
									</>
								}
								count={
									quests.filter((quest) => getQuestMapGroupsForQuest(quest).some((group) => group.key === map.key))
										.length
								}
							/>
						))}
					</>
				)}
				{section === "status" && (
					<>
						{STATUS_OPTIONS.map((option) => (
							<FilterOptionRow
								key={option.id}
								selected={selectedStatuses.has(option.id)}
								onClick={() => toggleStatus(option.id)}
								label={option.label}
								description={option.description}
								count={quests.filter((quest) => statusByQuestId.get(quest.id)?.status === option.id).length}
							/>
						))}
						{selectedStatuses.has("locked") && (
							<>
								<FilterGroupTitle>Locked reasons</FilterGroupTitle>
								<FilterSwitchRow
									checked={lockedFilters.showAll}
									onCheckedChange={(checked) => setLockedFilters({ showAll: checked })}
									label="Show all locked tasks"
									description="Include locked quests regardless of lock reason, loyalty or reputation"
									emphasized
								/>
								<fieldset
									className={cn("transition-opacity", lockedFilters.showAll && "opacity-35")}
									disabled={lockedFilters.showAll}
								>
									<FilterSwitchRow
										checked={lockedFilters.showPlayerLevel}
										onCheckedChange={(checked) => setLockedFilters({ showPlayerLevel: checked })}
										label="Player level"
										description="Show quests locked by your PMC level"
									/>
									{lockedFilters.showPlayerLevel && (
										<UpcomingRuleRow
											checked={lockedFilters.playerLevelUpcomingOnly}
											onChange={(checked) => setLockedFilters({ playerLevelUpcomingOnly: checked })}
											description="Only show quests within this many levels"
											value={lockedFilters.playerLevelLookahead}
											min={0}
											onValueChange={(value) => setLockedFilters({ playerLevelLookahead: value })}
										/>
									)}
									<FilterSwitchRow
										checked={lockedFilters.showTaskCount}
										onCheckedChange={(checked) => setLockedFilters({ showTaskCount: checked })}
										label="Number of completed quests"
										description="Show quests locked by trader task-count milestones"
									/>
									{lockedFilters.showTaskCount && (
										<UpcomingRuleRow
											checked={lockedFilters.taskCountUpcomingOnly}
											onChange={(checked) => setLockedFilters({ taskCountUpcomingOnly: checked })}
											description="Only show the next incomplete milestone (for example 1, then 3, then 5)"
										/>
									)}
									<FilterSwitchRow
										checked={lockedFilters.showPrerequisite}
										onCheckedChange={(checked) => setLockedFilters({ showPrerequisite: checked })}
										label="Previous quest incomplete"
										description="Show quests with unfinished prerequisite quests"
									/>
									{lockedFilters.showPrerequisite && (
										<UpcomingRuleRow
											checked={lockedFilters.prerequisiteUpcomingOnly}
											onChange={(checked) => setLockedFilters({ prerequisiteUpcomingOnly: checked })}
											description="Only show quests within this many missing prerequisites"
											value={lockedFilters.prerequisiteLookahead}
											min={1}
											onValueChange={(value) => setLockedFilters({ prerequisiteLookahead: value })}
										/>
									)}
									<FilterSwitchRow
										checked={lockedFilters.showFaction}
										onCheckedChange={(checked) => setLockedFilters({ showFaction: checked })}
										label="Incorrect faction"
										description="Show quests restricted to the other faction"
									/>
								</fieldset>
								<div className="mt-2 border-t border-highlight/8 px-3 py-2 text-[10px] leading-relaxed text-subtle-foreground">
									A locked quest must pass every applicable reason filter. Other gates, such as loyalty, reputation,
									prestige, and branches, remain visible.
								</div>
							</>
						)}
					</>
				)}
				{section === "sort" && (
					<>
						<FilterGroupTitle>Sort</FilterGroupTitle>
						{SORT_OPTIONS.map((option) => (
							<FilterOptionRow
								key={option.id}
								selected={sortMode === option.id}
								onClick={() => setSortMode(option.id)}
								label={option.label}
								description={option.description}
							/>
						))}
					</>
				)}
				{section === "filters" && (
					<>
						<FilterGroupTitle>Visibility</FilterGroupTitle>
						<FilterSwitchRow
							checked={showHiddenQuests}
							onCheckedChange={setShowHiddenQuests}
							label="Show hidden quests"
							description="Include quests you have chosen to hide"
						/>

						<FilterGroupTitle>Requirements</FilterGroupTitle>
						<FilterSwitchRow
							checked={filterByTraderRequirements}
							onCheckedChange={setFilterByTraderRequirements}
							label="Filter quests by reputation requirement"
							description="Use trader loyalty and Fence reputation unless Show all locked tasks is on for locked quests"
						/>

						<FilterGroupTitle>Grouping</FilterGroupTitle>
						<FilterSwitchRow
							checked={groupByMap}
							onCheckedChange={setGroupByMap}
							label="Group by map"
							description="Group by destination before trader and loyalty level"
						/>
						<FilterSwitchRow
							checked={groupByTrader}
							onCheckedChange={setGroupByTrader}
							label="Group by trader"
							description="Separate quests by their issuing trader"
						/>
						<FilterSwitchRow
							checked={groupByLoyaltyLevel}
							onCheckedChange={setGroupByLoyaltyLevel}
							label="Group by loyalty level"
							description="Separate quests by the issuing trader's required LL"
						/>

						<FilterGroupTitle>Quest types</FilterGroupTitle>
						<AnyRow
							active={selectedObjectiveCategories.size === 0}
							onClick={clearObjectiveCategories}
							count={quests.length}
						/>
						{objectiveCategories.map((category) => (
							<FilterOptionRow
								key={category}
								selected={selectedObjectiveCategories.has(category)}
								onClick={() => toggleObjectiveCategory(category)}
								label={OBJECTIVE_CATEGORY_LABELS[category]}
								count={quests.filter((quest) => getQuestObjectiveCategories(quest).has(category)).length}
							/>
						))}
					</>
				)}
			</div>
			<QuestMobileMenuSpacer />
		</div>
	);
}

const SORT_OPTIONS = [
	{
		id: "unlockOrder",
		label: "Unlock order",
		description: "Player level, then task-count milestone, while keeping quest chains together",
	},
	{ id: "default", label: "Quest chain", description: "Keep prerequisite quests together" },
	{ id: "level", label: "Player level", description: "Lowest required level first" },
	{ id: "xp", label: "Experience", description: "Highest XP reward first" },
	{ id: "unlockImpact", label: "Unlock impact", description: "Quests that unlock the most follow-ups first" },
] as const;

function UpcomingRuleRow({
	checked,
	onChange,
	description,
	value,
	min = 0,
	onValueChange,
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	description: string;
	value?: number;
	min?: number;
	onValueChange?: (value: number) => void;
}) {
	return (
		<div className="flex items-center gap-3 border-b border-highlight/5 bg-shadow/15 py-2 pl-7 pr-3">
			<label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
				<input
					type="checkbox"
					checked={checked}
					onChange={(event) => onChange(event.target.checked)}
					className="h-3.5 w-3.5 accent-[var(--brand)]"
				/>
				<span className="min-w-0">
					<span className="block text-xs text-foreground">Show upcoming only</span>
					<span className="block text-[10px] leading-relaxed text-subtle-foreground">{description}</span>
				</span>
			</label>
			{value !== undefined && onValueChange && (
				<input
					type="number"
					min={min}
					step={1}
					aria-label="Upcoming range"
					value={value}
					disabled={!checked}
					onChange={(event) => {
						const next = Number(event.target.value);
						if (Number.isFinite(next)) onValueChange(Math.max(min, Math.floor(next)));
					}}
					className="h-8 w-14 border border-highlight/10 bg-shadow/25 px-2 text-center font-mono text-xs text-foreground outline-none transition-colors focus:border-brand/50 disabled:cursor-not-allowed disabled:opacity-35"
				/>
			)}
		</div>
	);
}

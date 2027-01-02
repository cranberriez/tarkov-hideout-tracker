import { getQuestMapGroup } from "../quest-map-groups";
import {
	CheckCircle2,
	Check,
	Clock3,
	Star,
	Crown,
	Eye,
	EyeOff,
	KeyRound,
	Lock,
	MapPin,
	Map as MapIcon,
	Package,
	Pin,
	RotateCcw,
	XCircle,
} from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { useUserStore } from "@/lib/stores/useUserStore";
import { cn } from "@/lib/utils";
import { getQuestTraderTabLoyaltyLevel } from "@/lib/quests/quest-trader-completion-gates";
import { isEssentialQuest } from "@/lib/quests/quest-series";
import { eligibleQuestStock, questItemNeeds, questItemPreview } from "@/lib/quests/quest-summary";
import { ItemLink } from "@/components/entities/item-link";
import { ItemThumbnail } from "@/components/entities/item-thumbnail";
import { Tooltip, FloatingPortal, useFloatingPreview } from "@/components/ui/floating-preview";
import type { QuestItemNeed } from "@/types/quests";
import type { ItemSummary } from "@/types/items";
import { useQuestActions } from "../QuestActionsContext";
import { getQuestObjectiveCategories } from "./quest-workspace-utils";
import { QuestObjectiveTypeTag } from "./QuestObjectiveTypeTag";
import { useQuestRowData } from "./QuestWorkspaceContext";
import { QuestEndingMarker } from "./QuestEndingMarkers";

function QuestItemChip({
	need,
	item,
	inPreview = false,
}: {
	need: QuestItemNeed;
	item: ItemSummary;
	inPreview?: boolean;
}) {
	const owned = useUserStore((state) => state.itemCounts[item.id]);
	const have = eligibleQuestStock(need, owned);
	const label = `${have.toLocaleString("en-US")} / ${need.count.toLocaleString("en-US")}`;
	const status = `${label} ${need.firCount === need.count ? "found in raid" : need.firCount ? `eligible · ${need.firCount} required in raid` : "in inventory"}`;
	if (inPreview)
		return (
			<li className="flex items-center gap-2 py-1.5 text-xs">
				<ItemThumbnail item={item} size={28} foundInRaid={need.firCount > 0} />
				<span className="min-w-0 flex-1">{item.name}</span>
				<span
					aria-label={status}
					className={cn(
						"shrink-0 font-mono tabular-nums",
						have >= need.count ? "text-success" : "text-muted-foreground",
					)}
				>
					{label}
				</span>
			</li>
		);
	return (
		<ItemLink
			item={item}
			aria-label={`${item.name}, ${status}`}
			previewDetails={<span className="text-xs">Quest requirement · {status}</span>}
			className="relative z-10 inline-flex min-w-0 items-center gap-1 rounded bg-highlight/5 pr-1.5 text-[11px] hover:bg-highlight/10 focus-visible:outline-1 focus-visible:outline-brand"
		>
			<ItemThumbnail item={item} size={22} foundInRaid={need.firCount > 0} />
			<span className="max-w-24 truncate text-foreground">{item.shortName || item.name}</span>
			<span
				className={cn("shrink-0 font-mono tabular-nums", have >= need.count ? "text-success" : "text-muted-foreground")}
			>
				{label}
			</span>
		</ItemLink>
	);
}

function MoreQuestItems({
	needs,
	items,
	className,
}: {
	needs: QuestItemNeed[];
	items: Readonly<Record<string, ItemSummary>>;
	className: string;
}) {
	const preview = useFloatingPreview({ placement: "bottom-end", openDelay: 150 });
	return (
		<>
			<button
				type="button"
				{...preview.triggerProps}
				aria-label={`Show ${needs.length} more required ${needs.length === 1 ? "item" : "items"}`}
				aria-expanded={preview.open}
				onClick={() => preview.show(0)}
				className={cn(
					"relative z-10 h-[22px] shrink-0 rounded bg-highlight/5 px-1.5 font-medium text-muted-foreground hover:bg-highlight/10 hover:text-foreground focus-visible:outline-1 focus-visible:outline-brand",
					className,
				)}
			>
				+{needs.length}
			</button>
			<FloatingPortal
				open={preview.open}
				floatingProps={preview.floatingProps}
				className="w-80 max-w-[calc(100vw-16px)] rounded-md border border-highlight/15 bg-surface-raised px-3 py-1.5 text-foreground shadow-xl"
			>
				<div className="flex justify-between gap-2 border-b border-highlight/10 py-1.5 text-[11px] font-medium text-muted-foreground">
					<span>More required items</span>
					<span>Have / Need</span>
				</div>
				<ul className="divide-y divide-highlight/10">
					{needs.map((need) => (
						<QuestItemChip key={need.itemId} need={need} item={items[need.itemId]} inPreview />
					))}
				</ul>
			</FloatingPortal>
		</>
	);
}

function QuestItemChips({
	needs,
	items,
	compact,
}: {
	needs: QuestItemNeed[];
	items: Readonly<Record<string, ItemSummary>>;
	compact: boolean;
}) {
	const chips = (compact ? needs.slice(0, 3) : needs).map((need) => (
		<QuestItemChip key={need.itemId} need={need} item={items[need.itemId]} />
	));
	if (!compact) return <span className="flex flex-wrap gap-1.5">{chips}</span>;
	return (
		<span className="@container/needs flex min-w-0 items-center gap-1 text-[11px]">
			{chips[0]}
			{chips[1] && (
				<>
					<span className="hidden min-w-0 @min-[295px]/needs:flex">{chips[1]}</span>
					<MoreQuestItems needs={needs.slice(1)} items={items} className="@min-[295px]/needs:hidden" />
				</>
			)}
			{chips[2] && (
				<>
					<span className="hidden min-w-0 @min-[455px]/needs:flex">{chips[2]}</span>
					<MoreQuestItems
						needs={needs.slice(2)}
						items={items}
						className="hidden @min-[295px]/needs:inline @min-[455px]/needs:hidden"
					/>
				</>
			)}
			{needs.length > 3 && (
				<MoreQuestItems needs={needs.slice(3)} items={items} className="hidden @min-[455px]/needs:inline" />
			)}
		</span>
	);
}

export const QuestListItem = memo(function QuestListItem({
	questId,
	selected,
	highlighted,
	keepMode = true,
	includeElementId = true,
	compact = false,
	singleLine = false,
	groupedTrader = false,
	groupedLoyalty = false,
	mapOpen,
	mapRowKey,
	onToggleMap,
	actions,
	showTooltip = true,
}: {
	questId: string;
	selected: boolean;
	highlighted: boolean;
	/** Keep the planner/visualizer open when navigating; otherwise the details pane is shown. */
	keepMode?: boolean;
	includeElementId?: boolean;
	compact?: boolean;
	singleLine?: boolean;
	groupedTrader?: boolean;
	groupedLoyalty?: boolean;
	mapOpen?: boolean;
	mapRowKey?: string;
	actions?: React.ReactNode;
	showTooltip?: boolean;
	onToggleMap?: (key: string | null) => void;
}) {
	const {
		questHref,
		markInternalSelection,
		questsById,
		statusByQuestId,
		upcomingLockedQuestIds,
		retainQuestAfterCompletion,
	} = useQuestRowData();
	const quest = questsById.get(questId)!;
	const mapped =
		"objectives" in quest
			? quest.objectives.some((o) => o.locations?.some((location) => location.position))
			: quest.hasMappedLocation;
	const status = statusByQuestId.get(questId)!;
	const pinned = useUserStore((state) => !!state.pinnedQuests[questId]);
	const hidden = useUserStore((state) => !!state.ignoredQuests[questId]);
	const togglePinnedQuest = useUserStore((state) => state.togglePinnedQuest);
	const toggleIgnoredQuest = useUserStore((state) => state.toggleIgnoredQuest);
	const { requestToggleQuestCompletion, itemById } = useQuestActions();
	const completed = status.status === "completed";
	const failed = status.status === "failed";
	const resolved = completed || failed;
	const categories = [...getQuestObjectiveCategories(quest)].slice(0, 2);
	const traderImage = quest.trader.image4xLink ?? quest.trader.imageLink;
	const traderLoyaltyLevel = getQuestTraderTabLoyaltyLevel(quest);
	const essential = isEssentialQuest(quest.id);
	const count = "objectives" in quest ? quest.objectives.length : quest.objectiveCount;
	const objective =
		"objectives" in quest ? quest.objectives.map((o) => o.description).join(" · ") : quest.objectiveSearchText;
	const upcoming = upcomingLockedQuestIds.has(quest.id);
	const items = "objectives" in quest ? questItemPreview(quest.objectives) : quest.itemPreview;
	const needs = "objectives" in quest ? questItemNeeds(quest.objectives) : quest.itemNeeds;
	const itemLine =
		needs?.length && needs.every((need) => itemById[need.itemId]) ? (
			<QuestItemChips needs={needs} items={itemById} compact={compact} />
		) : (
			items && (
				<span className="flex min-w-0 items-center gap-1.5 text-xs text-foreground">
					<Package aria-hidden size={13} className="shrink-0 text-brand" />
					<span className="sr-only">Required items </span>
					<span className="truncate">{items}</span>
				</span>
			)
		);

	return (
		<article
			id={includeElementId ? `quest-workspace-${quest.id}` : undefined}
			className={cn(
				"group relative grid cursor-pointer overflow-hidden text-left transition-colors has-[a:focus-visible]:bg-highlight/6 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-brand",
				compact
					? cn(
							"items-center px-3 hover:bg-highlight/5",
							singleLine ? "min-h-9 py-0.5" : "min-h-12 py-2",
							groupedTrader
								? "grid-cols-[16px_minmax(0,1fr)]"
								: singleLine
									? "grid-cols-[30px_minmax(0,1fr)]"
									: "grid-cols-[40px_minmax(0,1fr)]",
						)
					: "min-h-20 grid-cols-[108px_minmax(0,1fr)]",
				quest.removed ? "border border-danger/70 bg-danger/5" : "border-b border-highlight/8 bg-[var(--card-bg)]",
				selected && "bg-highlight/6 shadow-[inset_3px_0_0_var(--brand)]",
				highlighted && "bg-highlight/10",
			)}
		>
			{compact ? (
				<div className="relative">
					{!groupedTrader && traderImage && (
						<img
							src={traderImage}
							alt={quest.trader.name}
							title={showTooltip ? quest.trader.name : undefined}
							className={cn("rounded-full object-cover", singleLine ? "size-5" : "size-7")}
						/>
					)}
					<div className={groupedTrader ? "absolute top-1/2 right-0 -translate-y-1/2" : "absolute -bottom-1 right-0"}>
						<QuestEndingMarker questId={questId} compact />
					</div>
				</div>
			) : (
				<div className="relative min-h-full overflow-hidden bg-[radial-gradient(circle_at_50%_45%,var(--surface-raised),var(--card-bg)_70%)]">
					{quest.taskImageLink ? (
						<img
							src={quest.taskImageLink}
							alt=""
							className={cn(
								"absolute inset-0 h-full w-full object-cover transition-transform group-hover:scale-[1.025]",
								resolved && "opacity-50",
							)}
						/>
					) : (
						<span className="absolute inset-0 flex items-center justify-center text-2xl font-semibold text-foreground/8">
							{quest.name.slice(0, 1)}
						</span>
					)}
					<div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[var(--card-bg)]/80" />
					<QuestEndingMarker questId={questId} />
				</div>
			)}
			<div
				className={
					compact
						? singleLine
							? "flex items-center gap-2 min-w-0"
							: "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-y-0.5 @min-[850px]:grid-cols-[clamp(180px,23cqw,320px)_130px_165px_minmax(0,1fr)_auto]"
						: "min-w-0 px-3 py-2.5 @min-[750px]:grid @min-[750px]:grid-cols-[clamp(190px,26cqw,340px)_minmax(0,1fr)_auto] @min-[750px]:gap-x-4"
				}
			>
				<div className={compact ? "contents" : "flex min-w-0 items-start gap-2 @min-[750px]:contents"}>
					<h3
						title={showTooltip ? quest.name : undefined}
						className={cn(
							"min-w-0 flex-1 truncate text-[13px] font-semibold leading-5 text-foreground",
							resolved && "text-subtle-foreground",
						)}
					>
						{/* Stretched link: the whole row navigates; action buttons sit above it. */}
						<Link
							prefetch={false}
							data-quest-row-link
							title={
								showTooltip
									? [`${quest.name} - ${quest.trader.name}`, items, objective].filter(Boolean).join("\n")
									: undefined
							}
							href={questHref(quest.id)}
							scroll={false}
							aria-current={selected ? "page" : undefined}
							onClick={(event) => {
								if (keepMode && !event.metaKey && !event.ctrlKey && !event.shiftKey) markInternalSelection(quest.id);
							}}
							className="outline-none after:absolute after:inset-0 after:content-['']"
						>
							{quest.name}
						</Link>
					</h3>
					<div
						className={
							compact
								? "order-last flex justify-end [grid-area:1/2/3/3] @min-[850px]:[grid-area:auto]"
								: "flex @min-[750px]:col-start-3 @min-[750px]:row-start-1 @min-[750px]:row-end-4 @min-[750px]:items-center @min-[750px]:justify-end"
						}
					>
						{actions ?? (
							<div className="relative z-10 flex shrink-0 items-center gap-0.5">
								<button
									type="button"
									title={hidden ? "Show quest" : "Hide quest"}
									aria-label={hidden ? "Show quest" : "Hide quest"}
									onClick={() => toggleIgnoredQuest(quest.id)}
									className={cn(
										"hidden h-7 w-7 items-center justify-center rounded text-subtle-foreground transition-colors hover:bg-special/8 hover:text-special lg:flex",
										hidden
											? "bg-special/8 text-special"
											: "[@media(hover:hover)]:group-[:not(:hover):not(:focus-within)]:opacity-0",
									)}
								>
									{hidden ? <Eye size={14} /> : <EyeOff size={14} />}
								</button>
								<button
									type="button"
									title={pinned ? "Unpin quest" : "Pin quest"}
									aria-label={pinned ? "Unpin quest" : "Pin quest"}
									aria-pressed={pinned}
									onClick={() => togglePinnedQuest(quest.id)}
									className={cn(
										"hidden h-7 w-7 items-center justify-center rounded text-subtle-foreground transition-colors hover:bg-info/8 hover:text-info lg:flex",
										pinned
											? "bg-info/8 text-info"
											: "[@media(hover:hover)]:group-[:not(:hover):not(:focus-within)]:opacity-0",
									)}
								>
									<Pin size={14} className={pinned ? "fill-current" : ""} />
								</button>
								<div className="flex shrink-0 items-center justify-end gap-0.5 lg:w-[58px]">
									{mapped && mapRowKey && onToggleMap && (
										<button
											type="button"
											title={mapOpen ? "Close map preview" : "Preview objective locations"}
											aria-label={`Preview map for ${quest.name}`}
											aria-expanded={mapOpen}
											onClick={() => onToggleMap(mapOpen ? null : mapRowKey)}
											className="flex size-7 items-center justify-center rounded text-subtle-foreground transition-colors hover:bg-brand/8 hover:text-brand aria-expanded:bg-brand/8 aria-expanded:text-brand"
										>
											<MapIcon size={14} />
										</button>
									)}
									<button
										type="button"
										title={completed ? "Mark incomplete" : "Mark complete"}
										aria-label={`${completed ? "Mark incomplete" : "Mark complete"}: ${quest.name}`}
										onClick={() => {
											if (!completed) retainQuestAfterCompletion(quest.id);
											requestToggleQuestCompletion(quest.id);
										}}
										className={cn(
											"group/complete relative flex h-7 w-7 items-center justify-center rounded transition-colors",
											completed
												? "bg-success/12 text-success hover:bg-danger/12 hover:text-danger"
												: failed
													? "bg-danger/10 text-danger hover:bg-danger/16 hover:text-danger"
													: "text-subtle-foreground hover:bg-brand/10 hover:text-brand",
										)}
									>
										{completed ? (
											<>
												<Check size={17} strokeWidth={2.5} className="group-hover/complete:hidden" />
												<RotateCcw size={15} className="hidden group-hover/complete:block" />
											</>
										) : failed ? (
											<XCircle size={15} />
										) : (
											<Check size={17} />
										)}
									</button>
								</div>
							</div>
						)}
					</div>
				</div>
				<div
					className={cn(
						"flex min-w-0 items-center gap-2 text-subtle-foreground",
						singleLine ? "max-w-[32%] text-[11px]" : compact ? "text-[11px] @min-[850px]:px-2" : "mt-0.5 text-[10px]",
					)}
				>
					{!compact && !groupedTrader && traderImage && (
						<img
							src={traderImage}
							alt={quest.trader.name}
							title={showTooltip ? quest.trader.name : undefined}
							className="relative size-5 shrink-0 rounded-full object-cover"
						/>
					)}
					{!groupedLoyalty && (
						<span
							role="img"
							aria-label={essential ? "Essential quest" : "Trader loyalty level " + traderLoyaltyLevel}
							title={
								showTooltip ? (essential ? "Essential quest" : "Trader loyalty level " + traderLoyaltyLevel) : undefined
							}
							className="relative flex size-4 shrink-0 items-center justify-center text-[11px] font-bold text-brand"
						>
							{essential ? (
								<Star size={14} className="fill-current text-warning" />
							) : traderLoyaltyLevel === 4 ? (
								<Crown size={14} />
							) : (
								["", "I", "II", "III"][traderLoyaltyLevel]
							)}
						</span>
					)}
					{status.status === "locked" ? (
						<Tooltip
							content={
								<div className="space-y-1 p-1">
									<strong>{upcoming ? "Upcoming" : "Locked"}</strong>
									{status.reasons.map((reason, i) => (
										<div key={i} className="text-muted-foreground">
											{reason.label}
										</div>
									))}
								</div>
							}
						>
							{(props) => (
								<span
									{...props}
									tabIndex={0}
									role="img"
									aria-label={(upcoming ? "Upcoming" : "Locked") + ": " + status.reasons.map((r) => r.label).join(", ")}
									className="group/lock relative z-10 flex size-4 shrink-0 cursor-help items-center justify-center rounded focus-visible:outline-brand"
								>
									{upcoming ? (
										<Clock3 size={14} className="text-warning" />
									) : (
										<Lock
											size={14}
											className="text-danger/80 group-hover/lock:fill-current group-focus-visible/lock:fill-current"
										/>
									)}
								</span>
							)}
						</Tooltip>
					) : failed ? (
						<XCircle size={14} className="text-danger" aria-label="Failed" />
					) : completed ? (
						<CheckCircle2 size={14} className="text-success" aria-label="Completed" />
					) : null}
					{quest.removed && <span className="shrink-0 text-danger">Removed</span>}
					{compact && quest.map && (
						<span className={cn("truncate", !singleLine && "@min-[850px]:hidden")}>
							{getQuestMapGroup(quest.map).name}
						</span>
					)}
					{(quest.minPlayerLevel ?? 0) > 0 && <span className="shrink-0">Lv {quest.minPlayerLevel}</span>}
					{("objectives" in quest
						? quest.objectives.some((objective) => objective.requiredKeyIds?.length)
						: quest.hasRequiredKeys) && (
						<span
							className="relative shrink-0 text-warning"
							title={showTooltip ? "Key required" : undefined}
							aria-label="Key required"
							role="img"
						>
							<KeyRound size={14} />
						</span>
					)}
				</div>

				<div
					className={cn(
						"min-w-0 items-center gap-2 font-medium text-subtle-foreground",
						singleLine ? "hidden" : compact ? "hidden text-[11px] @min-[850px]:flex" : "mt-1 flex text-[10px]",
					)}
				>
					{quest.map && (
						<span className="flex min-w-0 items-center gap-1 truncate">
							<MapPin size={10} /> {getQuestMapGroup(quest.map).name}
						</span>
					)}
					{categories.slice(0, compact ? 1 : 2).map((category) => (
						<QuestObjectiveTypeTag key={category} category={category} />
					))}
				</div>
				{!compact && (
					<div className="col-start-2 row-start-1 row-end-4 min-w-0 self-center @min-[750px]:border-l @min-[750px]:border-highlight/10 @min-[750px]:pl-4">
						<div className="mb-1 hidden gap-3 text-[11px] font-medium text-subtle-foreground @min-[750px]:flex">
							<span>
								{count} {count === 1 ? "objective" : "objectives"}
							</span>
							<span className="text-brand">{quest.experience.toLocaleString("en-US")} XP</span>
							{quest.kappaRequired && <span>Kappa</span>}
							{quest.lightkeeperRequired && <span>Lightkeeper</span>}
						</div>
						<p className="hidden text-xs leading-4 text-muted-foreground @min-[750px]:line-clamp-2">{objective}</p>
						{itemLine && <div className="mt-1.5">{itemLine}</div>}
					</div>
				)}
				{compact && !singleLine && (
					<span
						className="hidden truncate pr-3 text-xs text-subtle-foreground @min-[850px]:block"
						title={showTooltip && !itemLine ? objective : undefined}
					>
						{itemLine || objective}
					</span>
				)}
			</div>
		</article>
	);
});

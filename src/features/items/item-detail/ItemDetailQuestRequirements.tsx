"use client";

import { ArrowRight, CheckCircle, Circle, ExternalLink, Gift, PackageOpen } from "lucide-react";
import type {
	DerivedQuestAnyOfGroup,
	DerivedQuestItemQuest,
	DerivedQuestItemState,
	QuestRewardLink,
} from "@/lib/quests/quest-item-index";
import { useState } from "react";
import { QuestCompletionList } from "@/features/quests/QuestCompletionList";
import { StandaloneQuestDrawer } from "@/features/quests/GlobalQuestDrawer";
import { useQuestDetails } from "@/features/quests/useQuestDetails";
import type { QuestUnlock } from "./quest-unlocks";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { hasDisplayQuestLevel } from "@/lib/quests/quest-display";
import type { ItemSummary } from "@/types/items";
import { ItemDetailSection } from "./ItemDetailSection";
import { ItemDetailItemChip } from "./ItemDetailItemChip";
import { itemImageUrl } from "@/lib/utils/item-images";

export interface ItemDetailQuestRequirementsProps {
	questUnlocks: (id: string) => QuestUnlock[];
	selectedItemId: string;
	selectedItemImageLink?: string;
	questItemState: DerivedQuestItemState | null;
	questRewards: QuestRewardLink[];
	anyOfGroups: DerivedQuestAnyOfGroup[];
	itemDetailsById: Record<string, ItemSummary>;
	completedQuests: Record<string, boolean>;
}

export function ItemDetailQuestRequirements({
	selectedItemId,
	selectedItemImageLink,
	questItemState,
	questUnlocks,
	questRewards,
	anyOfGroups,
	itemDetailsById,
	completedQuests,
}: ItemDetailQuestRequirementsProps) {
	const requiredQuestCount = (questItemState?.relatedQuests.length ?? 0) + anyOfGroups.length;
	const totalQuests = requiredQuestCount + questRewards.length;
	if (totalQuests === 0) return null;

	const relatedQuests = [...(questItemState?.relatedQuests ?? [])].sort(
		(a, b) => Number(a.status === "completed") - Number(b.status === "completed"),
	);
	const sortedGroups = [...anyOfGroups].sort(
		(a, b) => Number(a.status === "completed") - Number(b.status === "completed"),
	);

	return (
		<div className="space-y-4">
			{requiredQuestCount > 0 && (
				<ItemDetailSection title="Required for quests">
					<div className="space-y-1.5">
						{relatedQuests.map((quest) => (
							<QuestRow
								key={quest.questId}
								quest={quest}
								unlocks={questUnlocks(quest.questId)}
								itemImageLink={selectedItemImageLink}
							/>
						))}
						{sortedGroups.map((group) => (
							<AnyOfGroupRow
								key={group.groupId}
								group={group}
								unlocks={questUnlocks(group.questId)}
								selectedItemId={selectedItemId}
								itemDetailsById={itemDetailsById}
							/>
						))}
					</div>
				</ItemDetailSection>
			)}
			{questRewards.length > 0 && (
				<ItemDetailSection title="Quest rewards">
					<div className="space-y-1.5">
						{questRewards.map((reward) => (
							<QuestRewardRow
								key={reward.questId}
								reward={reward}
								unlocks={questUnlocks(reward.questId)}
								itemImageLink={selectedItemImageLink}
								completed={!!completedQuests[reward.questId]}
							/>
						))}
					</div>
				</ItemDetailSection>
			)}
		</div>
	);
}

function QuestRewardRow({
	unlocks,
	reward,
	itemImageLink,
	completed,
}: {
	unlocks: QuestUnlock[];
	reward: QuestRewardLink;
	itemImageLink?: string;
	completed: boolean;
}) {
	return (
		<div className="rounded-xl bg-highlight/[0.035] px-4 py-3 hover:bg-highlight/[0.055]">
			<div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">
				<Gift size={15} className="shrink-0 text-brand" />
				{reward.traderImageLink ? (
					<img
						src={reward.traderImage4xLink ?? reward.traderImageLink}
						alt=""
						className="h-6 w-6 shrink-0 rounded-full object-cover"
					/>
				) : (
					<span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-highlight/10 text-[10px] text-muted-foreground">
						{reward.traderName[0]}
					</span>
				)}
				<div className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]">
					<div className="flex flex-wrap items-center gap-2">
						<span className="wrap-anywhere text-sm font-medium text-foreground">{reward.questName}</span>
						{completed && (
							<span className="rounded-md bg-success/10 px-1.5 py-0.5 text-[10px] text-success">Completed</span>
						)}
					</div>
					<QuestMetadata quest={reward} unlocks={unlocks} />
				</div>
				<ItemRequirementCount imageLink={itemImageLink} standardCount={reward.count} firCount={0} />
				<QuestActions questId={reward.questId} questName={reward.questName} wikiLink={reward.questWikiLink} />
			</div>
		</div>
	);
}

function QuestRow({
	quest,
	itemImageLink,
	unlocks,
}: {
	unlocks: QuestUnlock[];
	quest: DerivedQuestItemQuest;
	itemImageLink?: string;
}) {
	const standardCount = quest.requiredCount - quest.requiredFirCount;
	const isCompleted = useUserStoreHydrated() && quest.status === "completed";

	return (
		<div className="rounded-xl bg-highlight/[0.035] px-4 py-3 hover:bg-highlight/[0.055]">
			<div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">
				{isCompleted ? (
					<CheckCircle size={15} className="shrink-0 text-success" />
				) : (
					<Circle size={15} className="shrink-0 text-subtle-foreground" />
				)}
				{quest.traderImageLink ? (
					<img
						src={quest.traderImage4xLink ?? quest.traderImageLink}
						alt=""
						className="h-6 w-6 shrink-0 rounded-full object-cover"
					/>
				) : (
					<span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-highlight/10 text-[10px] text-muted-foreground">
						{quest.traderName[0]}
					</span>
				)}
				<div className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]">
					<div className="flex flex-wrap items-center gap-2">
						<span
							className={`wrap-anywhere text-sm font-medium ${
								isCompleted ? "text-muted-foreground line-through" : "text-foreground"
							}`}
						>
							{quest.questName}
						</span>
						<QuestStatus status={quest.status} />
					</div>
					<QuestMetadata quest={quest} unlocks={unlocks} />
				</div>
				<ItemRequirementCount
					imageLink={itemImageLink}
					standardCount={standardCount}
					firCount={quest.requiredFirCount}
				/>
				<QuestActions questId={quest.questId} questName={quest.questName} wikiLink={quest.questWikiLink} />
			</div>
		</div>
	);
}

function AnyOfGroupRow({
	unlocks,
	group,
	selectedItemId,
	itemDetailsById,
}: {
	unlocks: QuestUnlock[];
	group: DerivedQuestAnyOfGroup;
	selectedItemId: string;
	itemDetailsById: Record<string, ItemSummary>;
}) {
	const isCompleted = useUserStoreHydrated() && group.status === "completed";
	const [expanded, setExpanded] = useState(false);
	const needsDetails =
		expanded && (group.totalItemCount > group.itemIds.length || group.itemIds.some((id) => !itemDetailsById[id]));
	const details = useQuestDetails(needsDetails ? [group.questId] : []);
	const objective = details.quests[0]?.objectives.find((entry) => group.groupId === `${group.questId}:${entry.id}`);
	const ids = new Set(group.itemIds);
	if (objective && "itemIds" in objective) {
		for (const id of objective.itemIds) ids.add(id);
	}
	const extra = new Map(details.items.map((item) => [item.id, item]));
	const groupItems = [...ids]
		.map((itemId) => itemDetailsById[itemId] ?? extra.get(itemId))
		.filter((item): item is ItemSummary => !!item);
	const selectedItem = groupItems.find((item) => item.id === selectedItemId);
	const otherItems = groupItems.filter((item) => item.id !== selectedItemId);
	const ordered = selectedItem ? [selectedItem, ...otherItems] : groupItems;
	const previewItems = ordered.slice(0, 6);
	const hiddenItemCount = Math.max(group.totalItemCount - previewItems.length, 0);

	return (
		<div className="rounded-xl bg-highlight/[0.035] px-4 py-3 hover:bg-highlight/[0.055]">
			<div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">
				{isCompleted ? (
					<CheckCircle size={15} className="shrink-0 text-success" />
				) : (
					<Circle size={15} className="shrink-0 text-subtle-foreground" />
				)}
				{group.traderImageLink ? (
					<img
						src={group.traderImage4xLink ?? group.traderImageLink}
						alt=""
						className="h-6 w-6 shrink-0 rounded-full object-cover"
					/>
				) : (
					<span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-highlight/10 text-[10px] text-muted-foreground">
						{group.traderName[0]}
					</span>
				)}
				<div className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]">
					<div className="flex flex-wrap items-center gap-2">
						<span
							className={`wrap-anywhere text-sm font-medium ${
								isCompleted ? "text-muted-foreground line-through" : "text-foreground"
							}`}
						>
							{group.questName}
						</span>
						<span className="rounded-md bg-special/10 px-1.5 py-0.5 text-[10px] text-special">Item group</span>
						{group.requiredFirCount > 0 && (
							<span className="rounded-md bg-fir/10 px-1.5 py-0.5 text-[10px] text-fir">FiR</span>
						)}
						<QuestStatus status={group.status} />
					</div>
					<QuestMetadata quest={group} unlocks={unlocks} />
				</div>
				<ItemRequirementCount
					imageLink={selectedItem ? itemImageUrl(selectedItem) : undefined}
					standardCount={group.requiredCount}
					firCount={0}
				/>
				<QuestActions questId={group.questId} questName={group.questName} wikiLink={group.questWikiLink} />
			</div>
			<div className="mt-2 text-[11px] text-muted-foreground">
				<span className="font-semibold text-foreground">Any x{group.requiredCount}: </span>
				{group.objectiveLabel}
			</div>
			<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
				{(expanded ? ordered : previewItems).map((item) => (
					<ItemDetailItemChip
						key={item.id}
						item={item}
						preferShortName
						className={`text-[11px] ${item.id === selectedItemId ? "ring-1 ring-brand/25" : "opacity-75"}`}
					/>
				))}
				{hiddenItemCount > 0 && (
					<button
						type="button"
						aria-expanded={expanded}
						onClick={() => setExpanded(!expanded)}
						className="rounded px-2 py-1 text-xs font-medium text-brand hover:bg-brand/10"
					>
						{expanded ? "Show less" : `+${hiddenItemCount} more`}
					</button>
				)}
				{expanded &&
					(details.fetching ? (
						<span role="status">Loading items…</span>
					) : (
						groupItems.length < group.totalItemCount && (
							<span role="status" className="text-xs text-warning">
								{group.totalItemCount - groupItems.length} items unavailable
								{details.error && (
									<button type="button" onClick={details.retry} className="ml-2 underline">
										Retry
									</button>
								)}
							</span>
						)
					))}
			</div>
		</div>
	);
}

function QuestMetadata({
	quest,
	unlocks,
}: {
	quest: Pick<QuestRewardLink, "traderName" | "minPlayerLevel">;
	unlocks: QuestUnlock[];
}) {
	const ready = useUserStoreHydrated();
	return (
		<div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
			<span>{quest.traderName}</span>
			{!unlocks.length && hasDisplayQuestLevel(quest.minPlayerLevel) && <span>LVL {quest.minPlayerLevel}</span>}
			{ready &&
				unlocks.map(({ label, met, detail, members }, index) => (
					<QuestCompletionList key={index} members={members ?? []}>
						<span
							title={detail}
							className={`inline-flex max-w-full items-center gap-1 wrap-anywhere ${met ? "text-success" : "text-warning"}`}
						>
							{met ? <CheckCircle size={12} className="shrink-0" /> : <Circle size={11} className="shrink-0" />}
							<span className="sr-only">{met ? "Met: " : "Needed: "}</span>
							{label}
						</span>
					</QuestCompletionList>
				))}
		</div>
	);
}

/** Profile-dependent status: hidden until the saved profile loads (and in server HTML). */
function QuestStatus({ status }: { status: DerivedQuestItemQuest["status"] }) {
	const profileReady = useUserStoreHydrated();
	const styles = {
		available: "bg-info/10 text-info",
		future: "bg-warning/10 text-warning",
		completed: "bg-success/10 text-success",
		ignored: "bg-highlight/5 text-muted-foreground",
	};
	if (!profileReady) return null;
	return <span className={`rounded-md px-1.5 py-0.5 text-[10px] capitalize ${styles[status]}`}>{status}</span>;
}

function ItemRequirementCount({
	imageLink,
	standardCount,
	firCount,
}: {
	imageLink?: string;
	standardCount: number;
	firCount: number;
}) {
	return (
		<div className="flex min-w-[4.75rem] shrink-0 items-center justify-end gap-1.5 px-2">
			<span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-md bg-highlight/5">
				{imageLink ? (
					<img src={imageLink} alt="" className="h-6 w-6 object-contain" />
				) : (
					<PackageOpen size={13} className="text-muted-foreground" />
				)}
			</span>
			{standardCount > 0 && (
				<span className="min-w-6 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
					×{standardCount}
				</span>
			)}
			{firCount > 0 && (
				<span className="whitespace-nowrap font-mono text-xs font-semibold text-fir">FiR ×{firCount}</span>
			)}
		</div>
	);
}

function QuestActions({
	questId,
	questName,
	wikiLink,
}: {
	questId: string;
	questName: string;
	wikiLink?: string | null;
}) {
	const [open, setOpen] = useState(false);
	return (
		<div className="flex shrink-0 items-center gap-3 text-[11px] max-sm:ml-auto">
			<button
				type="button"
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
				aria-label={`View quest: ${questName}`}
				className="flex items-center gap-1 font-medium text-foreground transition-colors hover:text-brand"
			>
				View <ArrowRight size={12} />
			</button>
			{open && <StandaloneQuestDrawer id={questId} onClose={() => setOpen(false)} />}
			{wikiLink && (
				<a
					href={wikiLink}
					target="_blank"
					rel="noopener noreferrer"
					className="flex items-center gap-1 text-muted-foreground underline decoration-highlight/25 underline-offset-2 transition-colors hover:text-foreground"
				>
					Wiki <ExternalLink size={10} />
				</a>
			)}
		</div>
	);
}

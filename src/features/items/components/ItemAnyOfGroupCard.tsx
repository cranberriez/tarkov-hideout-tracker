"use client";

import { useEffect, useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { ItemImage } from "@/components/entities/item-image";
import type { DerivedQuestAnyOfGroup } from "@/lib/quests/quest-item-index";
import { formatNumber } from "@/lib/utils/format-number";
import { useUserStore, type ItemSize } from "@/lib/stores/useUserStore";
import { cn } from "@/lib/utils";
import type { ItemSummary } from "@/types/items";
import { ownedForQuestGroup } from "../checklist-requirements";

interface ItemAnyOfGroupCardProps {
	group: DerivedQuestAnyOfGroup;
	items: ItemSummary[];
	size: ItemSize;
	onOpenQuest: (questId: string) => void;
}

function GroupPreview({ items }: { items: ItemSummary[] }) {
	const [index, setIndex] = useState(0);
	const previews = items.slice(0, 3);
	const length = previews.length;

	useEffect(() => {
		if (length < 2) return;
		const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
		const timer = window.setInterval(() => {
			if (!motion.matches) setIndex((current) => (current + 1) % length);
		}, 1600);
		return () => window.clearInterval(timer);
	}, [length]);

	return (
		<span aria-hidden className="relative isolate flex h-12 w-14 shrink-0 items-center justify-center">
			{!length && <BookOpen className="text-warning" size={24} />}
			{previews.map((item, position) => {
				const layer = (position + length - (index % length)) % length;
				return (
					<span
						key={item.id}
						className={cn(
							"absolute inline-flex bg-card shadow-md motion-safe:transition-[translate,rotate,opacity] motion-safe:duration-300",
							layer === 0 && "z-10",
							layer === 1 && "translate-x-2 rotate-[8deg] opacity-60",
							layer === 2 && "-translate-x-2 -rotate-[8deg] opacity-60",
						)}
					>
						<ItemImage item={item} size={40} />
					</span>
				);
			})}
		</span>
	);
}

export function ItemAnyOfGroupCard({ group, items, size, onOpenQuest }: ItemAnyOfGroupCardProps) {
	const expanded = size === "Expanded";
	const icon = size === "Icon";
	const owned = useUserStore((state) => ownedForQuestGroup(group, state.itemCounts));
	const count = (
		<span
			className={cn(
				"font-mono font-normal",
				expanded ? "block text-[11px]" : "text-xs",
				owned >= group.requiredCount ? "text-success" : group.isFirRequired ? "text-fir" : "text-brand",
			)}
		>
			{!expanded && group.isFirRequired && "FiR "}
			{formatNumber(owned)}
			<span className="mx-[2px] text-muted-foreground">/</span>
			{formatNumber(group.requiredCount)}
		</span>
	);

	return (
		<button
			type="button"
			aria-haspopup="dialog"
			onClick={() => onOpenQuest(group.questId)}
			title={group.objectiveLabel}
			className={cn(
				"group flex h-full min-w-0 cursor-pointer gap-2 border bg-card text-left transition-colors hover:border-info focus-visible:outline-2 focus-visible:outline-brand",
				expanded ? "flex-col rounded-lg p-3" : "items-center rounded-md p-2",
				icon && "relative flex-col text-center",
			)}
		>
			<span className={cn("flex w-full min-w-0 gap-2", icon ? "flex-col items-center" : "items-start")}>
				<GroupPreview items={items} />
				<span className="min-w-0 flex-1">
					<span className={cn("line-clamp-2 font-bold leading-tight", icon ? "text-xs" : "text-sm")}>
						{group.questName}
					</span>
					{!icon && (
						<span className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">{group.objectiveLabel}</span>
					)}
					{!expanded && (
						<span className="mt-1 block text-xs text-muted-foreground">
							{count} · {group.totalItemCount} options
						</span>
					)}
				</span>
				<ChevronRight size={16} className={cn("shrink-0 text-subtle-foreground group-hover:text-info", icon && "absolute right-1 top-2")} />
			</span>
			{expanded && (
				<span className="mt-auto grid w-full grid-cols-2 gap-2">
					<span className="rounded bg-shadow/30 p-1.5">
						<span className="mb-0.5 block text-[10px] uppercase tracking-wide text-subtle-foreground">Required</span>
						{count}
					</span>
					<span className="rounded bg-shadow/30 p-1.5">
						<span className="mb-0.5 block text-[10px] uppercase tracking-wide text-subtle-foreground">Eligible items</span>
						<span className="block text-sm font-medium leading-tight">{group.totalItemCount}</span>
					</span>
				</span>
			)}
		</button>
	);
}

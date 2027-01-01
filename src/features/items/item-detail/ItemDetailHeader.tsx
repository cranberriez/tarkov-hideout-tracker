"use client";

import type { ItemSummary } from "@/types/items";
import type { NeedBreakdown } from "@/lib/utils/item-needs";
import { ExternalLink, PackageOpen } from "lucide-react";
import { itemImageUrl, itemTarkovDevUrl } from "@/lib/utils/item-images";

import type { ItemDetailDemandSummary } from "./item-detail-summary";
import styles from "./ItemDetailHeader.module.css";

interface ItemDetailHeaderProps {
	compact?: boolean;
	item: ItemSummary;
	headingLevel?: "h1" | "h2";
	demand: ItemDetailDemandSummary;
	needsBreakdown: NeedBreakdown | null;
}

export function ItemDetailHeader({
	compact,
	item,
	headingLevel: Heading = "h2",
	demand,
	needsBreakdown,
}: ItemDetailHeaderProps) {
	const imageLink = itemImageUrl(item, "512");
	const categoryLabel = item.category?.normalizedName !== "item" ? item.category?.name.replace(/\s+item$/i, "") : null;

	return (
		<div
			className={`${styles.hero} grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 p-5 lg:gap-x-6 lg:p-6 ${compact ? "lg:grid-cols-[7rem_minmax(0,1fr)]" : "lg:grid-cols-[18.5rem_minmax(0,1fr)]"}`}
		>
			<div className="contents">
				<div className={`${styles.preview} flex items-center justify-center lg:row-span-2 lg:h-full`}>
					{imageLink ? (
						<img
							src={imageLink}
							alt={item.name}
							className={`relative size-20 object-contain p-1 drop-shadow-lg lg:w-full ${compact ? "lg:h-28" : "lg:h-36"}`}
						/>
					) : (
						<PackageOpen className="h-7 w-7 text-muted-foreground" />
					)}
				</div>
				<div className="min-w-0 pr-10 lg:pr-14">
					{categoryLabel && (
						<div className="mb-1.5 flex flex-wrap gap-1.5">
							<span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-hover">
								{categoryLabel}
							</span>
						</div>
					)}
					<Heading className="text-base wrap-anywhere font-semibold leading-tight sm:text-2xl text-foreground">
						{item.name}
					</Heading>
					<div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
						{item.wikiLink && (
							<a
								href={item.wikiLink}
								target="_blank"
								rel="noopener noreferrer"
								className="flex items-center gap-1 transition-colors hover:text-brand"
							>
								Wiki <ExternalLink size={10} />
							</a>
						)}
						<a
							href={itemTarkovDevUrl(item)}
							target="_blank"
							rel="noopener noreferrer"
							className="flex items-center gap-1 transition-colors hover:text-brand"
						>
							Tarkov.dev <ExternalLink size={10} />
						</a>
					</div>
				</div>
			</div>
			{demand.totalRequiredCount > 0 && (
				<dl className="col-span-full grid w-fit max-w-full grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs lg:col-start-2 lg:col-end-3">
					<DemandRow label="Hideout" total={demand.hideoutRequiredCount} fir={demand.hideoutRequiredFirCount} />
					<DemandRow label="Quests" total={demand.questRequiredCount} fir={demand.questRequiredFirCount} />
					{needsBreakdown &&
						needsBreakdown.effectiveHave > 0 &&
						(needsBreakdown.isSatisfied ? (
							<div className="col-span-2 text-brand">
								<dt className="sr-only">Status</dt>
								<dd>Covered by inventory</dd>
							</div>
						) : (
							<DemandRow label="Still needed" total={needsBreakdown.neededTotal} fir={needsBreakdown.neededFir} />
						))}
				</dl>
			)}
		</div>
	);
}

function DemandRow({ label, total, fir }: { label: string; total: number; fir: number }) {
	if (!total) return null;
	return (
		<div className="contents">
			<dt className="font-medium text-muted-foreground">{label}</dt>
			<dd className="flex flex-wrap gap-x-3 gap-y-1">
				{total > fir && (
					<span className="whitespace-nowrap">
						<strong className="font-mono text-sm text-brand">{total - fir}</strong> standard
					</span>
				)}
				{fir > 0 && (
					<span className="whitespace-nowrap">
						<strong className="font-mono text-sm text-fir">{fir}</strong> FiR
					</span>
				)}
			</dd>
		</div>
	);
}

"use client";

import { useLayoutEffect, useRef } from "react";
import type { ItemSummary } from "@/types/items";
import { ExternalLink, PackageOpen } from "lucide-react";
import { itemImageUrl, itemTarkovDevUrl } from "@/lib/utils/item-images";

import type { ItemDetailDemandSummary } from "./item-detail-summary";
import styles from "./ItemDetailHeader.module.css";

interface ItemDetailHeaderProps {
	compact?: boolean;
	inlineInventory?: boolean;
	item: ItemSummary;
	headingLevel?: "h1" | "h2";
	demand: ItemDetailDemandSummary;
}

export function ItemDetailHeader({
	compact,
	inlineInventory,
	item,
	headingLevel: Heading = "h2",
	demand,
}: ItemDetailHeaderProps) {
	const title = useRef<HTMLHeadingElement>(null);
	useLayoutEffect(() => {
		const heading = title.current;
		const summary = heading?.closest(`.${styles.summary}`);
		if (!inlineInventory || !heading || !summary) return;
		// Measure at the normal column width, independently of the expanded layout.
		const measure = () => {
			summary.classList.remove(styles.wideTitle);
			const lineHeight = parseFloat(getComputedStyle(heading).lineHeight);
			summary.classList.toggle(styles.wideTitle, heading.offsetHeight > 2 * lineHeight + 1);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(summary, { box: "border-box" });
		document.fonts.addEventListener("loadingdone", measure);
		return () => {
			observer.disconnect();
			document.fonts.removeEventListener("loadingdone", measure);
			summary.classList.remove(styles.wideTitle);
		};
	}, [inlineInventory, item.name]);

	const imageLink = itemImageUrl(item, "512");
	const categoryLabel = item.category?.normalizedName !== "item" ? item.category?.name.replace(/\s+item$/i, "") : null;

	return (
		<div
			className={`${styles.hero} grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 p-5 lg:gap-x-6 lg:p-6 ${compact ? "lg:grid-cols-[7rem_minmax(0,1fr)]" : "lg:grid-cols-[18.5rem_minmax(0,1fr)]"}`}
		>
			<div className="contents">
				<div className={`${styles.preview} row-span-2 flex items-center justify-center lg:h-full`}>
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
				<div className={`${styles.identity} min-w-0 pr-10 ${inlineInventory ? "lg:pr-0" : "lg:pr-14"}`}>
					{categoryLabel && (
						<div className="mb-1.5 flex flex-wrap gap-1.5">
							<span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-hover">
								{categoryLabel}
							</span>
						</div>
					)}
					<Heading
						ref={title}
						className="text-balance text-base wrap-anywhere font-semibold leading-tight sm:text-2xl text-foreground"
					>
						{item.name}
					</Heading>
				</div>
				<div className={`${styles.metadata} min-w-0 max-lg:col-start-2`}>
					<div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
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
					{demand.totalRequiredCount > 0 && (
						<dl className="mt-3 grid w-fit max-w-full grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs">
							<DemandRow label="Hideout" total={demand.hideoutRequiredCount} fir={demand.hideoutRequiredFirCount} />
							<DemandRow label="Quests" total={demand.questRequiredCount} fir={demand.questRequiredFirCount} />
						</dl>
					)}
				</div>
			</div>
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

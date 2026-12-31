"use client";

import { ItemImage } from "@/components/entities/item-image";
import { traderInfo } from "@/lib/data/traders";
import { formatEuros, formatRoubles } from "@/lib/utils/market-price";
import { cn } from "@/lib/utils";
import type { CurrentPrice } from "@/types/prices";
import { decisionAppearance } from "../../uploader/DecisionMarker";
import { bestSellOffer } from "../../uploader/decision-model";
import type { ItemNeed, SaveReason } from "../demand/item-demand-model";
import type { InventoryTile } from "./inventory-model";
import { QuestLink } from "@/components/entities/quest-link";
import { StationLink } from "@/components/entities/station-link";

export function InventoryInspector({
	tile,
	need,
	price,
}: {
	tile: InventoryTile;
	need?: ItemNeed;
	price?: CurrentPrice;
}) {
	const { row, stacks, keep, surplus, decision, split } = tile;
	const { item, checklist } = row;
	const offer = bestSellOffer(price);
	const format = price?.traderCurrency === "EUR" ? formatEuros : formatRoubles;
	const standardOnly = stacks.length === 1 && stacks[0] === "nonFir";
	const reasons = checklist?.reasons ?? need?.reasons ?? [];
	const uses = standardOnly ? reasons.filter((reason) => reason.count > reason.firCount) : reasons;
	const extraReason = !reasons.length
		? "No remaining hideout or quest requirements."
		: standardOnly && reasons.some((r) => r.firCount > 0) && !uses.length
			? "Only found-in-raid copies qualify for the remaining requirements."
			: "Other copies cover the requirements this stack can satisfy.";
	function breakdown(key: "keep" | "surplus") {
		if (!split || stacks.length < 2) return null;
		return (
			<p className="text-xs text-muted-foreground">
				{[
					split.fir[key] && split.fir[key].toLocaleString("en-US") + " FiR",
					split.nonFir[key] && split.nonFir[key].toLocaleString("en-US") + " non-FiR",
				]
					.filter(Boolean)
					.join(" + ")}
			</p>
		);
	}
	const { Icon, ink } = decisionAppearance[decision.action];
	return (
		<aside aria-label="Item details" className="min-w-0 bg-card text-sm lg:rounded-md lg:border lg:border-border-color">
			<header className="flex items-center gap-3 p-4 max-lg:pr-12">
				{item && <ItemImage item={item} size={52} aria-label="" className="rounded bg-shadow/40" />}
				<h2 className="break-words min-w-0 font-semibold leading-snug">{item?.name ?? "Unknown item"}</h2>
			</header>
			<dl className="border-y border-border-color bg-shadow/20 px-4 py-2 text-xs">
				{stacks.map((k) => (
					<div className="flex items-center justify-between py-1" key={k}>
						<dt className={k === "fir" ? "text-fir" : "text-muted-foreground"}>
							{k === "fir" ? "Found in raid" : "Non-FiR"}
						</dt>
						<dd className="font-mono font-semibold tabular-nums">{row[k].toLocaleString("en-US")}</dd>
					</div>
				))}
				{!stacks.length && (
					<div className="flex justify-between">
						<dt>Owned</dt>
						<dd>0</dd>
					</div>
				)}
				{checklist && (
					<div className="flex justify-between py-1">
						<dt>Checklist target</dt>
						<dd>
							{checklist.count.toLocaleString("en-US")}
							{checklist.firCount > 0 && " (" + checklist.firCount.toLocaleString("en-US") + " FiR)"}
						</dd>
					</div>
				)}
				{offer && (
					<div className="flex justify-between gap-2 py-1">
						<dt className="text-muted-foreground">
							{offer.venue === "flea" ? "Flea market" : offer.traderId ? traderInfo(offer.traderId).name : "Trader"} per
							item
						</dt>
						<dd className="font-mono">{format(offer.unit)}</dd>
					</div>
				)}
			</dl>
			{keep > 0 && (
				<section className="space-y-2 p-4">
					<h3 className="flex items-center gap-2 font-semibold text-success">
						<decisionAppearance.KEEP.Icon size={16} />
						Keep <span className="ml-auto font-mono">{keep.toLocaleString("en-US")}</span>
					</h3>
					{breakdown("keep")}
				</section>
			)}
			{surplus > 0 && (
				<section className={cn("space-y-2 p-4", keep > 0 && "border-t border-border-color")}>
					<h3 className={cn("flex items-center gap-2 font-semibold", ink)}>
						<Icon size={16} />
						{decision.action === "HOLD" ? "Wait" : "Sell"}
						<span className="ml-auto font-mono">{surplus.toLocaleString("en-US")}</span>
					</h3>
					{breakdown("surplus")}
					<p className="text-xs leading-relaxed">{extraReason}</p>
					<p className="text-xs leading-relaxed text-muted-foreground">{decision.why}</p>
					{offer && (
						<p className="flex justify-between gap-2 text-xs">
							<span>{offer.venue === "flea" ? "Value before fees" : "Surplus value"}</span>
							<span className="font-mono">{format(offer.unit * surplus)}</span>
						</p>
					)}
				</section>
			)}
			{reasons.length > 0 && <InventoryRequirements reasons={reasons} />}
			{(!item || stacks.some((k) => row[k] < 0)) && (
				<p className="break-words p-4 text-xs text-muted-foreground">
					{!item
						? "Missing from game data: " + row.id + ". Edit counts in List view."
						: "Negative counts mean more copies were used than recorded."}
				</p>
			)}
		</aside>
	);
}

function InventoryRequirements({ reasons }: { reasons: readonly SaveReason[] }) {
	return (
		<div className="space-y-4 border-t border-border-color p-4">
			{(["hideout", "quest", "kappa"] as const).map((kind) => {
				const entries = reasons.filter((reason) => reason.kind === kind).sort((a, b) => Number(b.now) - Number(a.now));
				if (!entries.length) return null;
				return (
					<section key={kind}>
						<h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							{kind === "hideout" ? "Hideout upgrades" : kind === "quest" ? "Quests" : "Kappa"}
						</h3>
						<ul className="divide-y divide-border-color/50">
							{entries.map((reason) => (
								<li key={reason.id} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
									<span className="min-w-0 break-words">
										{reason.station ? (
											<StationLink station={reason.station} className="hover:text-brand">
												{reason.label}
											</StationLink>
										) : reason.questId ? (
											<QuestLink questId={reason.questId} name={reason.label} className="hover:text-brand">
												{reason.label}
											</QuestLink>
										) : (
											reason.label
										)}
										{reason.tool && <span className="ml-1 text-muted-foreground">(tool)</span>}
										{reason.options && (
											<span className="block text-muted-foreground">Any of {reason.options} items</span>
										)}
									</span>
									<span className="shrink-0 text-right font-mono tabular-nums">
										{reason.options ? reason.filled + " of " : "×"}
										{reason.count.toLocaleString("en-US")}
										{reason.firCount > 0 && (
											<span className="ml-1 text-fir">
												{reason.firCount === reason.count
													? "FiR"
													: "(" + reason.firCount.toLocaleString("en-US") + " FiR)"}
											</span>
										)}
									</span>
								</li>
							))}
						</ul>
					</section>
				);
			})}
		</div>
	);
}

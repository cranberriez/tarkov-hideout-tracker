"use client";

import type { CurrentPrice } from "@/types/prices";
import { ChartCandlestick, Check, Clock3, Info, Store, X } from "lucide-react";
import { FloatingPortal, useFloatingPreview } from "@/components/ui/floating-preview";
import { PriceChange } from "@/components/entities/price-change";
import { MarketTimingBanner } from "@/components/entities/market-timing-banner";
import { describeMarketTiming } from "@/lib/utils/market-timing";
import { formatTraderValue, formatRoubles, getFleaPriceEstimate } from "@/lib/utils/market-price";
import { ItemDetailSection } from "./ItemDetailSection";
import { ItemDetailPriceStability } from "./ItemDetailPriceStability";
import { traderImageUrl, traderInfo } from "@/lib/data/traders";

interface ItemDetailMarketProps {
	separateTraders?: boolean;
	marketPrice: CurrentPrice;
	relativeUpdatedAt: string | null;
	valuationCount: number;
	isFiat: boolean;
	minLevelForFlea?: number | null;
	playerLevel: number;
}

export function hasItemMarketData(marketPrice: CurrentPrice | null | undefined) {
	if (!marketPrice) return false;
	return (
		(marketPrice.fleaStability !== "unavailable" && getFleaPriceEstimate(marketPrice) !== null) ||
		Boolean(
			marketPrice.sellFor?.some((offer) =>
				marketPrice.traderCurrency === "EUR" ? (offer.price ?? 0) > 0 : offer.priceRUB > 0,
			),
		)
	);
}

export function ItemDetailMarket({
	separateTraders,
	marketPrice,
	relativeUpdatedAt,
	valuationCount,
	isFiat,
	minLevelForFlea,
	playerLevel,
}: ItemDetailMarketProps) {
	if (!hasItemMarketData(marketPrice)) return null;

	const canSellOnFlea = minLevelForFlea != null && playerLevel >= minLevelForFlea;
	const fleaPrice = marketPrice.fleaStability === "unavailable" ? null : getFleaPriceEstimate(marketPrice);
	const unstable = !isFiat && marketPrice.fleaStability === "unstable";
	const marketTiming = isFiat || fleaPrice == null ? null : describeMarketTiming(marketPrice);
	const traderValuationCount = Math.max(1, Math.floor(valuationCount));
	const value = (offer: NonNullable<CurrentPrice["sellFor"]>[number]) =>
		marketPrice.traderCurrency === "EUR" ? (offer.price ?? 0) : offer.priceRUB;
	const topTraderValuations = (marketPrice.sellFor ?? [])
		.filter((offer) => value(offer) > 0)
		.sort((a, b) => value(b) - value(a))
		.slice(0, 3);
	const details = [
		marketPrice.low24hPrice != null ? { label: "24h low", value: formatRoubles(marketPrice.low24hPrice) } : null,
		marketPrice.high24hPrice != null ? { label: "24h high", value: formatRoubles(marketPrice.high24hPrice) } : null,
	].filter((detail): detail is { label: string; value: string } => Boolean(detail));

	const split = separateTraders && fleaPrice != null;
	const traders = topTraderValuations.length > 0 && (
		<div className={split ? "space-y-2" : "space-y-1.5 lg:space-y-1"}>
			{topTraderValuations.map((offer) => {
				return (
					<div key={offer.traderId} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-xs lg:p-0">
						<img
							src={traderImageUrl(offer.traderId)}
							alt=""
							className="size-7 shrink-0 rounded-full object-cover lg:size-5"
						/>
						<span className="min-w-0 flex-1 truncate text-muted-foreground">{traderInfo(offer.traderId).name}</span>
						<span className="min-w-0 wrap-anywhere text-right font-mono text-sm font-semibold text-foreground">
							{formatTraderValue(offer, traderValuationCount, marketPrice)}
						</span>
					</div>
				);
			})}
		</div>
	);

	return (
		<>
			<ItemDetailSection
				icon={fleaPrice == null ? Store : ChartCandlestick}
				title={isFiat ? "Exchange value" : fleaPrice == null ? "Sell to trader" : "Market"}
				aside={
					<div className="flex flex-wrap items-center justify-end gap-2">
						{!isFiat && minLevelForFlea != null && fleaPrice != null && (
							<span className="flex items-center gap-1 rounded bg-highlight/[0.03] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
								LVL {minLevelForFlea}
								{canSellOnFlea ? (
									<Check size={11} strokeWidth={2.5} className="text-success" />
								) : (
									<X size={11} strokeWidth={2.5} className="text-danger" />
								)}
							</span>
						)}
						{relativeUpdatedAt && (
							<span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
								<Clock3 size={11} /> {relativeUpdatedAt}
							</span>
						)}
					</div>
				}
			>
				{fleaPrice != null && (
					<div className="space-y-1">
						<div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
							<div
								className={`min-w-0 wrap-anywhere font-mono text-2xl font-semibold lg:text-xl ${unstable ? "text-warning" : "text-foreground"}`}
							>
								{unstable ? "~" : ""}
								{formatRoubles(fleaPrice)}
							</div>
							{marketPrice.changeLast48hPercent != null && <PriceChange value={marketPrice.changeLast48hPercent} />}
						</div>
						<div className="flex items-center justify-between gap-4 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
							<span className="flex items-center gap-1">
								{isFiat ? "Rouble cost" : "Flea estimate"}
								{unstable && <PriceStabilityInfo marketPrice={marketPrice} />}
							</span>
							{!isFiat && marketPrice.lastOfferCount != null && (
								<span className="text-right">
									{`${new Intl.NumberFormat("en-US").format(marketPrice.lastOfferCount)} offers`}
								</span>
							)}
						</div>
					</div>
				)}

				{marketTiming && <MarketTimingBanner timing={marketTiming} className="mt-2 wrap-anywhere" />}

				{fleaPrice != null && details.length > 0 && !isFiat && (
					<div className="mt-4 flex flex-wrap gap-x-6 gap-y-1">
						{details.map((detail) => (
							<div key={detail.label} className="flex min-w-0 items-baseline gap-1.5">
								<div className="shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">{detail.label}</div>
								<div className="wrap-anywhere text-right font-mono text-sm text-foreground lg:text-xs">
									{detail.value}
								</div>
							</div>
						))}
					</div>
				)}

				{fleaPrice == null && traders}
			</ItemDetailSection>
			{fleaPrice != null && traders && (
				<ItemDetailSection title="Trader value" icon={Store} className={split ? "sm:col-start-2 lg:col-auto" : "mt-3"}>
					{traders}
				</ItemDetailSection>
			)}
		</>
	);
}

function PriceStabilityInfo({ marketPrice }: { marketPrice: CurrentPrice }) {
	const preview = useFloatingPreview({ placement: "bottom-end", openDelay: 150 });
	return (
		<>
			<button
				{...preview.triggerProps}
				type="button"
				aria-label="Why is this flea estimate approximate?"
				className="flex size-5 shrink-0 items-center justify-center rounded text-warning hover:bg-warning/10"
				onClick={() => preview.show(0)}
			>
				<Info size={13} />
			</button>
			<FloatingPortal
				open={preview.open}
				floatingProps={preview.floatingProps}
				className="w-72 max-w-[calc(100vw-1rem)] rounded-md border border-border-color bg-surface-raised shadow-xl"
			>
				<ItemDetailPriceStability marketPrice={marketPrice} />
			</FloatingPortal>
		</>
	);
}

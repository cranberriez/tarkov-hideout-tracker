"use client";

import type { CurrentPrice } from "@/types/prices";
import { Check, Clock3, Store, X } from "lucide-react";
import { PriceChange } from "@/components/entities/price-change";
import { MarketTimingBanner } from "@/components/entities/market-timing-banner";
import { describeMarketTiming } from "@/lib/utils/market-timing";
import { formatTraderValue, formatRoubles, getFleaPriceEstimate, hasFleaMarketData } from "@/lib/utils/market-price";
import { ItemDetailSection } from "./ItemDetailSection";
import { ItemDetailPriceStability } from "./ItemDetailPriceStability";
import { traderImageUrl, traderInfo } from "@/lib/data/traders";

interface ItemDetailMarketProps {
	marketPrice: CurrentPrice;
	relativeUpdatedAt: string | null;
	valuationCount: number;
	isFiat: boolean;
	minLevelForFlea?: number | null;
	playerLevel: number;
}

export function hasItemMarketData(marketPrice: CurrentPrice | null | undefined) {
	return Boolean(
		marketPrice &&
		(marketPrice.traderCurrency === "EUR" ||
			hasFleaMarketData(marketPrice) ||
			marketPrice.lastOfferCount != null ||
			marketPrice.sellFor?.some((offer) => offer.priceRUB > 0)),
	);
}

export function ItemDetailMarket({
	marketPrice,
	relativeUpdatedAt,
	valuationCount,
	isFiat,
	minLevelForFlea,
	playerLevel,
}: ItemDetailMarketProps) {
	if (!hasItemMarketData(marketPrice)) return null;

	const hasFleaData = hasFleaMarketData(marketPrice);
	const canSellOnFlea = minLevelForFlea != null && playerLevel >= minLevelForFlea;
	const fleaPrice = getFleaPriceEstimate(marketPrice);
	const unstable = !isFiat && marketPrice.fleaStability === "unstable";
	const marketTiming = isFiat ? null : describeMarketTiming(marketPrice);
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

	return (
		<ItemDetailSection
			title={isFiat ? "Exchange value" : "Market"}
			className="border-t border-border-color"
			aside={
				<div className="flex flex-wrap items-center justify-end gap-2">
					{!isFiat &&
						(minLevelForFlea != null || !hasFleaData) &&
						(minLevelForFlea != null && hasFleaData ? (
							<span className="flex items-center gap-1 rounded bg-highlight/[0.03] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
								LVL {minLevelForFlea}
								{canSellOnFlea ? (
									<Check size={11} strokeWidth={2.5} className="text-success" />
								) : (
									<X size={11} strokeWidth={2.5} className="text-danger" />
								)}
							</span>
						) : (
							<span className="rounded bg-danger/8 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-danger/90">
								No flea
							</span>
						))}
					{relativeUpdatedAt && (
						<span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
							<Clock3 size={11} /> {relativeUpdatedAt}
						</span>
					)}
				</div>
			}
		>
			{fleaPrice != null && (
				<div className="flex-col items-end justify-between gap-3 rounded-md border border-border-color bg-shadow/25 px-2.5 py-2">
					<div className="flex items-center justify-between gap-4 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
						<span>{isFiat ? "Rouble cost" : "Flea estimate"}</span>
						{!isFiat && marketPrice.lastOfferCount != null && (
							<span className="text-right">
								{`${new Intl.NumberFormat("en-US").format(marketPrice.lastOfferCount)} offers`}
							</span>
						)}
					</div>
					<div className="flex min-w-0 flex-wrap items-end justify-between gap-x-2">
						<div
							className={`mt-1 flex-col items-start font-mono text-2xl font-semibold ${unstable ? "text-warning" : "text-foreground"}`}
						>
							<div className="wrap-anywhere">{formatRoubles(fleaPrice)}</div>
							{unstable && <span className="text-[10px] font-normal">value unstable</span>}
						</div>
						{marketPrice.changeLast48hPercent != null && <PriceChange value={marketPrice.changeLast48hPercent} />}
					</div>
				</div>
			)}

			{marketTiming && <MarketTimingBanner timing={marketTiming} className="mt-2 wrap-anywhere" />}

			{unstable && <ItemDetailPriceStability marketPrice={marketPrice} />}

			{!isFiat && marketPrice.fleaStability === "unavailable" && (
				<div className="mt-2 text-xs text-muted-foreground">
					Flea unavailable{marketPrice.lastOfferCount != null ? ` · ${marketPrice.lastOfferCount} offers` : ""}
				</div>
			)}

			{details.length > 0 && !isFiat && (
				<div className="mt-4 grid grid-cols-2">
					{details.map((detail) => (
						<div key={detail.label} className="px-3 py-2.5">
							<div className="text-[10px] uppercase tracking-wide text-muted-foreground">{detail.label}</div>
							<div className="mt-1 wrap-anywhere font-mono text-sm text-foreground">{detail.value}</div>
						</div>
					))}
				</div>
			)}

			{topTraderValuations.length > 0 && (
				<div className="mt-3">
					<div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
						<Store size={12} /> Trader value
					</div>
					<div className="space-y-1.5">
						{topTraderValuations.map((offer) => {
							return (
								<div key={offer.traderId} className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-xs">
									<img
										src={traderImageUrl(offer.traderId)}
										alt=""
										className="h-5 w-5 shrink-0 rounded-full object-cover"
									/>
									<span className="min-w-0 flex-1 truncate text-muted-foreground">
										{traderInfo(offer.traderId).name}
									</span>
									<span className="min-w-0 wrap-anywhere text-right font-mono text-foreground">
										{formatTraderValue(offer, traderValuationCount, marketPrice)}
									</span>
								</div>
							);
						})}
					</div>
				</div>
			)}
		</ItemDetailSection>
	);
}

import { GAME_MODE_CONFIG } from "../game-mode";
import type { Snapshot } from "../../../catalog-generator/src/model";
import type { HigherLowerPageData } from "../../types/contracts";
import { playableItems, type ValueRow } from "../games/higher-lower-values";
import { traderClues } from "../games/trader-alibi-clues";

export function higherLower({ mode, items, market }: Pick<Snapshot, "mode" | "items" | "market">): HigherLowerPageData {
	// The game compares roubles. Seasonal offers already include their RUB equivalent.
	const currency = mode === GAME_MODE_CONFIG.KORD.dataMode && !market.fleaEnabled ? "EUR" : "RUB";
	const observations = new Map(market.analytics.map((row) => [row.id, row]));
	const rows = new Map<string, ValueRow>();
	for (const item of items) {
		const observation = market.fleaEnabled && item.onFleaMarket ? observations.get(item.id) : undefined;
		const median =
			observation && (observation.confidence === "high" || observation.confidence === "medium")
				? observation.median7d
				: null;
		const prices = (market.offers[item.id] ?? [])
			.filter((offer) => offer.currency === currency && Number.isFinite(offer.priceRUB))
			.map((offer) => offer.priceRUB);
		const cost = Math.min(...prices);
		rows.set(item.id, {
			id: item.id,
			name: item.name,
			image512pxLink: item.image512pxLink ?? null,
			types: item.itemTypes ?? [],
			defaultPresetId: item.defaultPresetId ?? null,
			presetParts: item.presetContents?.length ? item.presetContents : null,
			flea: median && Number.isFinite(median) && median > 0 ? Math.round(median) : null,
			trader: Number.isFinite(cost) && cost > 0 ? Math.round(cost) : null,
		});
	}
	return { mode, items: playableItems(rows), error: null };
}

export function traderAlibi({
	mode,
	quests,
	barters,
	market,
}: Pick<Snapshot, "mode" | "quests" | "barters" | "market">) {
	return traderClues(
		mode,
		quests.filter((q) => !q.removed).map((q) => ({ traderId: q.trader.id, objectives: q.objectives })),
		barters,
		Object.entries(market.offers).flatMap(([itemId, offers]) =>
			offers.map(({ traderId, minTraderLevel }) => ({ itemId, traderId, minTraderLevel })),
		),
	);
}

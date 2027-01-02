import {
	getQuestReferencedItemIds,
	getRecipeGraphItemIds,
	getStationItemIds,
} from "../../src/server/queries/query-utils";
import type { Catalog, Market } from "./source";

function uniqueIds(label: string, rows: readonly { id: string }[]) {
	if (!rows.length) throw new Error("Empty " + label);
	const ids = new Set<string>();
	for (const { id } of rows) {
		if (!id?.trim() || ids.has(id)) throw new Error("Missing or duplicate " + label + " ID: " + id);
		ids.add(id);
	}
	return ids;
}

// Market values are a separate input so a worker can supply its own snapshot later.
export function assemble(catalog: Catalog, market: Market) {
	const { items, stations, quests, crafts, barters, traders, mode } = catalog;
	if (market.mode !== mode) throw new Error("Market mode mismatch");
	if (market.version !== catalog.version) throw new Error("Market catalog version mismatch");
	const ids = uniqueIds("items", items);
	for (const [name, rows] of Object.entries({ stations, quests, crafts, barters, traders })) uniqueIds(name, rows);
	if (!Object.keys(market.prices).length || !Object.keys(market.offers).length)
		throw new Error(mode + " empty prices or offers");
	if (!market.analytics.length && market.fleaEnabled) throw new Error(mode + " empty market analytics");
	if (!market.fleaEnabled && market.analytics.length) throw new Error("Unexpected analytics for trader-only mode");
	if (market.analytics.length) uniqueIds("analytics", market.analytics);
	const absent = (values: string[]) => [...new Set(values.filter((id) => !ids.has(id)))].sort();
	const unknown = absent([
		...Object.keys(market.prices),
		...Object.keys(market.offers),
		...market.analytics.map((row) => row.id),
	]);
	if (unknown.length) throw new Error("Unknown market item IDs: " + unknown.join(","));
	const missing = {
		stations: absent(getStationItemIds(stations)),
		quests: absent(getQuestReferencedItemIds(quests)),
		recipes: absent(
			getRecipeGraphItemIds(
				barters,
				crafts.map((craft) => ({ ...craft, requiredQuestItems: [] })),
			),
		),
		questOnlyInputs: absent(crafts.flatMap((craft) => craft.requiredQuestItems.map((input) => input.itemId))),
		presets: absent(
			items.flatMap((item) => [
				...(item.defaultPresetId ? [item.defaultPresetId] : []),
				...(item.presetContents ?? []).map((p) => p.itemId),
			]),
		),
		prices: items.filter((i) => !Object.hasOwn(market.prices, i.id)).map((i) => i.id),
	};
	// Quest-only inputs have a separate identity space. Preserve their requirement IDs.
	for (const key of ["stations", "quests", "recipes", "presets", "prices"] as const) {
		if (missing[key].length) throw new Error(mode + " unresolved " + key + " item IDs: " + missing[key].join(","));
	}
	return { format: 1, ...catalog, market, missing };
}
export type Snapshot = ReturnType<typeof assemble>;

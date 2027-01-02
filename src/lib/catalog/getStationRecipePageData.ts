import { FUEL_TANK_ITEM_IDS, GENERATOR_STATION_ID, GRAPHICS_CARD_ITEM_ID } from "../cfg/hideout-power";
import { BITCOIN_FARM_STATION_ID, PHYSICAL_BITCOIN_ITEM_ID } from "../price-calculation/craft-rules";
import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getProfitPageData } from "./getProfitPageData";

/** Station crafts and their complete backwards acquisition graph, never the global profit graph. */
export async function getStationRecipePageData(
	mode: TarkovDataMode,
	stationId: string,
	dataRepository: TarkovDataRepository,
) {
	const extraItemIds =
		stationId === BITCOIN_FARM_STATION_ID
			? [...FUEL_TANK_ITEM_IDS, GRAPHICS_CARD_ITEM_ID, PHYSICAL_BITCOIN_ITEM_ID]
			: stationId === GENERATOR_STATION_ID
				? [...FUEL_TANK_ITEM_IDS]
				: [];
	// Keep failures in the normal partial-data contract; never fall back to loading all recipes.
	const graph = Promise.resolve().then(() => {
		if (!dataRepository.recipes.getForStation) throw new Error("Station recipe reads are unavailable");
		return dataRepository.recipes.getForStation(mode, stationId, extraItemIds);
	});
	return getProfitPageData(
		mode,
		{
			...dataRepository,
			recipes: {
				getCrafts: async () => (await graph).crafts,
				getBarters: async () => (await graph).barters,
			},
		},
		{ includePrices: false, extraItemIds, compactSources: true },
	);
}

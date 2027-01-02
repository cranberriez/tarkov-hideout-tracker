import { getHideoutPageData } from "./getHideoutPageData";
import { getProfitPageData } from "./getProfitPageData";
import { getStationRecipePageData } from "./getStationRecipePageData";
import type { LocalCatalog } from "./local";

type Source = Pick<LocalCatalog, "mode" | "repo">;

export function hideout({ mode, repo }: Source, stationId?: string) {
	return getHideoutPageData(mode, repo, { includePrices: false, stationId });
}

export function profit({ mode, repo }: Source) {
	return getProfitPageData(mode, repo, { includePrices: false });
}

export function recipes({ mode, repo }: Source, stationId: string) {
	return getStationRecipePageData(mode, stationId, repo);
}

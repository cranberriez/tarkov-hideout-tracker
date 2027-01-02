import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getStationRecipePageData as project } from "../../lib/catalog/getStationRecipePageData";
import { getDefaultRepository } from "./query-utils";

export async function getStationRecipePageData(
	mode: TarkovDataMode,
	stationId: string,
	repository?: TarkovDataRepository,
) {
	return project(mode, stationId, repository ?? (await getDefaultRepository()));
}

import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getDefaultRepository } from "./query-utils";
import { getKappaChecklistPageData as project } from "../../lib/catalog/getKappaChecklistPageData";

export async function getKappaChecklistPageData(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options: { includePrices?: boolean } = {},
) {
	return project(mode, repository ?? (await getDefaultRepository()), options);
}
export { COLLECTOR_QUEST_ID_BY_MODE } from "../../lib/catalog/getKappaChecklistPageData";

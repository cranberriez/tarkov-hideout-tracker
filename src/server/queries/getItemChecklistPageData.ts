import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getDefaultRepository } from "./query-utils";
import { getItemChecklistPageData as project } from "../../lib/catalog/getItemChecklistPageData";

export async function getItemChecklistPageData(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options: { includePrices?: boolean } = {},
) {
	return project(mode, repository ?? (await getDefaultRepository()), options);
}

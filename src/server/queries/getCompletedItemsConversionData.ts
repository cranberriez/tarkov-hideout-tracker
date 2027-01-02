import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getDefaultRepository } from "./query-utils";
import { getCompletedItemsConversionData as project } from "../../lib/catalog/getCompletedItemsConversionData";

export async function getCompletedItemsConversionData(mode: TarkovDataMode, repository?: TarkovDataRepository) {
	return project(mode, repository ?? (await getDefaultRepository()));
}

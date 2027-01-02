import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getItemUsageData as project } from "../../lib/catalog/getItemUsageData";
import { getDefaultRepository } from "./query-utils";

export async function getItemUsageData(itemId: string, mode: TarkovDataMode, repository?: TarkovDataRepository) {
	return project(itemId, mode, repository ?? (await getDefaultRepository()));
}

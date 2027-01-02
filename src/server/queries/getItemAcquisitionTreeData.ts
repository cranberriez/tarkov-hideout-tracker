import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getItemAcquisitionTreeData as project } from "../../lib/catalog/getItemAcquisitionTreeData";
import { getDefaultRepository } from "./query-utils";

export async function getItemAcquisitionTreeData(
	itemId: string,
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
) {
	return project(itemId, mode, repository ?? (await getDefaultRepository()));
}

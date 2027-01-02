import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getItemRelationsData as project } from "../../lib/catalog/getItemRelationsData";
import { getDefaultRepository } from "./query-utils";

export async function getItemRelationsData(itemId: string, mode: TarkovDataMode, repository?: TarkovDataRepository) {
	return project(itemId, mode, repository ?? (await getDefaultRepository()));
}

import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getDefaultRepository } from "./query-utils";
import { getLegacyProfileConversionData as project } from "../../lib/catalog/getLegacyProfileConversionData";

export async function getLegacyProfileConversionData(mode: TarkovDataMode, repository?: TarkovDataRepository) {
	return project(mode, repository ?? (await getDefaultRepository()));
}

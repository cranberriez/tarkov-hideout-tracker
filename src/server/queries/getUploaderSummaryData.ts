import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getUploaderSummaryData as project } from "../../lib/catalog/getUploaderSummaryData";
import { getDefaultRepository } from "./query-utils";

export async function getUploaderSummaryData(mode: TarkovDataMode, repository?: TarkovDataRepository) {
	return project(mode, repository ?? (await getDefaultRepository()));
}

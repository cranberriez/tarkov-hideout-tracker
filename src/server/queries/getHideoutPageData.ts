import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getHideoutPageData as project } from "../../lib/catalog/getHideoutPageData";
import { getDefaultRepository } from "./query-utils";

export async function getHideoutPageData(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options?: Parameters<typeof project>[2],
) {
	return project(mode, repository ?? (await getDefaultRepository()), options);
}

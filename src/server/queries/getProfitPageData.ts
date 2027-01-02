import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getProfitPageData as project } from "../../lib/catalog/getProfitPageData";
import { getDefaultRepository } from "./query-utils";

export async function getProfitPageData(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options?: Parameters<typeof project>[2],
) {
	return project(mode, repository ?? (await getDefaultRepository()), options);
}

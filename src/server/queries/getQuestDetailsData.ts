import type { TarkovDataRepository } from "@/types/catalog-repository";
import type { TarkovDataMode } from "@/types/common";
import { getQuestDetailsData as project, type QuestDetailsQueryOptions } from "../../lib/catalog/getQuestDetailsData";
import { getDefaultRepository } from "./query-utils";

export type { QuestDetailsData, QuestDetailsQueryOptions } from "../../lib/catalog/getQuestDetailsData";

export async function getQuestDetailsData(
	mode: TarkovDataMode,
	questIds: readonly string[],
	repository?: TarkovDataRepository,
	options: QuestDetailsQueryOptions = {},
) {
	return project(mode, questIds, repository ?? (await getDefaultRepository()), options);
}

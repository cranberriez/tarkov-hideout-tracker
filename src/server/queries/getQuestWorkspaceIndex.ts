import type { TarkovDataMode } from "@/types/common";
import type { QuestWorkspaceIndexData } from "@/types/quest-workspace";
import type { TarkovDataRepository } from "@/types/catalog-repository";
import {
	getQuestPreviewItems as preview,
	getQuestWorkspaceIndex as project,
} from "../../lib/catalog/getQuestWorkspaceIndex";
import { DatabaseTransientReadError } from "../db/errors";
import { getDefaultRepository } from "./query-utils";
import type { QuestDetailsQueryOptions } from "./getQuestDetailsData";

const isRetryable = (error: unknown) => error instanceof DatabaseTransientReadError;

export function getQuestPreviewItems(mode: TarkovDataMode, repo: TarkovDataRepository, index: QuestWorkspaceIndexData) {
	return preview(mode, repo, index, isRetryable);
}

export function getQuestWorkspaceIndex(
	mode: TarkovDataMode,
	repository?: TarkovDataRepository,
	options: QuestDetailsQueryOptions = {},
) {
	return project(mode, repository ?? getDefaultRepository(), options, isRetryable);
}

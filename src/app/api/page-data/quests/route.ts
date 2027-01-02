import { selectQuestProgress } from "@/lib/quests/selectQuestProgress";
import { NextRequest, NextResponse } from "next/server";
import { isCompleteQuestWorkspaceIndex } from "@/lib/query/page-data";
import { isDev } from "@/lib/is-dev";
import { SHOW_REMOVED_QUESTS } from "@/features/quests/quest-feature-flags";
import { DEV_QUEST_FIXTURES, DEV_QUEST_QUERY } from "@/features/quests/dev-quest-fixture";
import { getQuestWorkspaceIndex } from "@/server/queries/getQuestWorkspaceIndex";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/quests");
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	const rootId = request.nextUrl.searchParams.get("rootId");
	if (rootId !== null && (!rootId.trim() || rootId.length > 128))
		return NextResponse.json(
			{ error: "Invalid quest ID" },
			{ status: 400, headers: cacheHeaders("page-data/quests", "invalid") },
		);
	const showDevQuest = isDev && request.nextUrl.searchParams.get("q") === DEV_QUEST_QUERY;
	try {
		const { data, catalogVersion } = await withPageRepository(mode, async (repository, catalogVersion) => ({
			data: await getQuestWorkspaceIndex(mode, repository, {
				showRemovedQuests: SHOW_REMOVED_QUESTS,
				displayQuestAdditions: showDevQuest ? DEV_QUEST_FIXTURES : [],
			}),
			catalogVersion,
		}));
		if (rootId) {
			const rows = data.quests ? selectQuestProgress(data.quests, rootId) : null;
			return NextResponse.json(
				{
					rootId,
					rows,
					catalogVersion,
					error: data.error ?? (rows ? null : "Quest missing from index."),
					retryable: data.retryable,
				},
				{ headers: cacheHeaders("page-data/quests", completeOr(!!rows && !data.error)) },
			);
		}
		return NextResponse.json(
			{ ...data, catalogVersion },
			{
				headers: cacheHeaders("page-data/quests", completeOr(isCompleteQuestWorkspaceIndex(data))),
			},
		);
	} catch (error) {
		console.error("Quest index could not be loaded", error);
		return NextResponse.json(
			{ error: "Quest index could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/quests", "error") },
		);
	}
}

import { NextRequest, NextResponse } from "next/server";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { getQuestPreviewItems, getQuestWorkspaceIndex } from "@/server/queries/getQuestWorkspaceIndex";
import { SHOW_REMOVED_QUESTS } from "@/features/quests/quest-feature-flags";
import { DEV_QUEST_FIXTURES, DEV_QUEST_QUERY } from "@/features/quests/dev-quest-fixture";
import { isDev } from "@/lib/is-dev";

export async function GET(request: NextRequest) {
	const param = readModeParam(request, "page-data/quests/items");
	if (!param.ok) return param.response;
	const { mode } = param;
	try {
		const data = await withPageRepository(mode, async (repo) => {
			const index = await getQuestWorkspaceIndex(mode, repo, {
				showRemovedQuests: SHOW_REMOVED_QUESTS,
				displayQuestAdditions:
					isDev && request.nextUrl.searchParams.get("q") === DEV_QUEST_QUERY ? DEV_QUEST_FIXTURES : [],
			});
			return getQuestPreviewItems(mode, repo, index);
		});
		return NextResponse.json(data, { headers: cacheHeaders("page-data/quests/items", completeOr(!data.error)) });
	} catch {
		return NextResponse.json(
			{ error: "Quest items unavailable." },
			{ status: 503, headers: cacheHeaders("page-data/quests/items", "error") },
		);
	}
}

import { NextRequest, NextResponse } from "next/server";
import { SHOW_REMOVED_QUESTS } from "@/features/quests/quest-feature-flags";
import { DEV_QUEST_FIXTURES, DEV_QUEST_QUERY } from "@/features/quests/dev-quest-fixture";
import { isDev } from "@/lib/is-dev";
import { getQuestDetailsData } from "@/server/queries/getQuestDetailsData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { readModeParam } from "@/app/api/_lib/mode-params";

const MAX_QUEST_IDS = 50;
const MAX_QUEST_ID_LENGTH = 128;

function badRequest(error: string) {
	return NextResponse.json({ error }, { status: 400, headers: cacheHeaders("quests/details", "invalid") });
}

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "quests/details");
	if (!modeParam.ok) return modeParam.response;
	const rawIds = request.nextUrl.searchParams.get("ids");
	if (!rawIds) return badRequest("At least one quest ID is required");
	const splitIds = rawIds.split(",").map((id) => id.trim());
	if (splitIds.some((id) => id.length === 0)) return badRequest("Quest IDs cannot be empty");
	if (splitIds.some((id) => id.length > MAX_QUEST_ID_LENGTH)) return badRequest("Quest ID is too long");
	const ids = [...new Set(splitIds)].sort();
	if (ids.length > MAX_QUEST_IDS) return badRequest(`At most ${MAX_QUEST_IDS} quest IDs may be requested`);
	const showDevQuest = isDev && request.nextUrl.searchParams.get("q") === DEV_QUEST_QUERY;

	try {
		const { data, catalogVersion } = await withPageRepository(modeParam.mode, async (repository, catalogVersion) => ({
			data: await getQuestDetailsData(modeParam.mode, ids, repository, {
				showRemovedQuests: SHOW_REMOVED_QUESTS,
				displayQuestAdditions: showDevQuest ? DEV_QUEST_FIXTURES : [],
			}),
			catalogVersion,
		}));
		const complete =
			data.errors.quests === null &&
			data.errors.items === null &&
			data.unresolvedQuestIds.length === 0 &&
			data.unresolvedItemIds.length === 0;
		const outcome = !complete ? "partial" : ids.length === 1 ? "complete" : "bulk";
		return NextResponse.json({ ...data, catalogVersion }, { headers: cacheHeaders("quests/details", outcome) });
	} catch (error) {
		console.error("Quest details could not be loaded", error);
		return NextResponse.json(
			{ error: "Quest details could not be loaded" },
			{ status: 503, headers: cacheHeaders("quests/details", "error") },
		);
	}
}

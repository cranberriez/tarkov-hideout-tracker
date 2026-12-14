import { NextRequest, NextResponse } from "next/server";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { getTraderAlibiPageData } from "@/server/db/trader-alibi";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/games/trader-alibi");
	if (!modeParam.ok) return modeParam.response;
	try {
		const data = await getTraderAlibiPageData(modeParam.mode);
		return NextResponse.json(data, { headers: cacheHeaders("page-data/games/trader-alibi", "complete") });
	} catch (error) {
		console.error("Trader Alibi data could not be loaded", error);
		return NextResponse.json(
			{ error: "Game data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/games/trader-alibi", "error") },
		);
	}
}

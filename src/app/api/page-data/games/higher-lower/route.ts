import { NextRequest, NextResponse } from "next/server";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";
import { getHigherLowerPageData } from "@/server/db/higher-lower";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/games/higher-lower");
	if (!modeParam.ok) return modeParam.response;
	try {
		const data = await getHigherLowerPageData(modeParam.mode);
		return NextResponse.json(data, {
			headers: cacheHeaders("page-data/games/higher-lower", completeOr(data.error === null)),
		});
	} catch (error) {
		console.error("Higher or Lower data could not be loaded", error);
		return NextResponse.json(
			{ error: "Game data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/games/higher-lower", "error") },
		);
	}
}

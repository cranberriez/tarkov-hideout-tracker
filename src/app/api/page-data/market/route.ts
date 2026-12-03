import { NextRequest, NextResponse } from "next/server";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";
import { isCompleteMarketPageData } from "@/lib/query/page-data";
import { getMarketPageData } from "@/server/db/market-page";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/market");
	if (!modeParam.ok) return modeParam.response;
	try {
		const data = await getMarketPageData(modeParam.mode);
		return NextResponse.json(data, {
			headers: cacheHeaders("page-data/market", completeOr(isCompleteMarketPageData(data))),
		});
	} catch (error) {
		console.error("Market page data could not be loaded", error);
		return NextResponse.json(
			{ error: "Market data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/market", "error") },
		);
	}
}

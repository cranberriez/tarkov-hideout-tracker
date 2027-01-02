import { NextRequest, NextResponse } from "next/server";
import { isCompleteProfitPageData } from "@/lib/query/page-data";
import { getProfitPageData } from "@/server/queries/getProfitPageData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const includePrices = request.nextUrl.searchParams.get("prices") !== "none";
	const routeId = includePrices ? "page-data/profit:priced" : "page-data/profit:unpriced";
	const modeParam = readModeParam(request, routeId);
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	try {
		const data = await withPageRepository(mode, (repository) => getProfitPageData(mode, repository, { includePrices }));
		return NextResponse.json(data, { headers: cacheHeaders(routeId, completeOr(isCompleteProfitPageData(data))) });
	} catch (error) {
		console.error("Profit page data could not be loaded", error);
		return NextResponse.json(
			{ error: "Profit page data could not be loaded" },
			{ status: 503, headers: cacheHeaders(routeId, "error") },
		);
	}
}

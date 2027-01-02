import { NextRequest, NextResponse } from "next/server";
import { isCompleteHideoutPageData, isCompleteProfitPageData } from "@/lib/query/page-data";
import { getHideoutPageData } from "@/server/queries/getHideoutPageData";
import { getStationRecipePageData } from "@/server/queries/getStationRecipePageData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const stationId = request.nextUrl.searchParams.get("stationId");
	const view = request.nextUrl.searchParams.get("view");
	const routeId = view === "recipes" ? "page-data/station:recipes" : "page-data/station";
	const modeParam = readModeParam(request, routeId);
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	if (!stationId || !/^[a-zA-Z0-9_-]{1,100}$/.test(stationId) || (view !== null && view !== "recipes")) {
		return NextResponse.json(
			{ error: "A station ID and supported view are required" },
			{ status: 400, headers: cacheHeaders(routeId, "invalid") },
		);
	}
	try {
		if (view === "recipes") {
			const data = await withPageRepository(mode, (repository) =>
				getStationRecipePageData(mode, stationId, repository),
			);
			// Catalog inputs are version-keyed; trader offers are the only volatile input and prices are excluded.
			return NextResponse.json(data, { headers: cacheHeaders(routeId, completeOr(isCompleteProfitPageData(data))) });
		}
		const data = await withPageRepository(mode, (repository) =>
			getHideoutPageData(mode, repository, { includePrices: false, stationId }),
		);
		return NextResponse.json(data, { headers: cacheHeaders(routeId, completeOr(isCompleteHideoutPageData(data))) });
	} catch (error) {
		console.error("Station data could not be loaded", error);
		return NextResponse.json(
			{ error: "Station data could not be loaded" },
			{ status: 503, headers: cacheHeaders(routeId, "error") },
		);
	}
}

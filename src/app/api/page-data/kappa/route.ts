import { NextRequest, NextResponse } from "next/server";
import { isCompleteKappaChecklistPageData } from "@/lib/query/page-data";
import { getKappaChecklistPageData } from "@/server/queries/getKappaChecklistPageData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/kappa");
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	try {
		const data = await withPageRepository(mode, (repository) =>
			getKappaChecklistPageData(mode, repository, { includePrices: false }),
		);
		return NextResponse.json(data, {
			headers: cacheHeaders("page-data/kappa", completeOr(isCompleteKappaChecklistPageData(data))),
		});
	} catch (error) {
		console.error("Kappa page data could not be loaded", error);
		return NextResponse.json(
			{ error: "Kappa page data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/kappa", "error") },
		);
	}
}

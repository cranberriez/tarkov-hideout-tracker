import { NextRequest, NextResponse } from "next/server";
import { isCompleteItemChecklistPageData } from "@/lib/query/page-data";
import { getItemChecklistPageData } from "@/server/queries/getItemChecklistPageData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/items");
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	try {
		const data = await withPageRepository(mode, (repository) =>
			getItemChecklistPageData(mode, repository, { includePrices: false }),
		);
		return NextResponse.json(data, {
			headers: cacheHeaders("page-data/items", completeOr(isCompleteItemChecklistPageData(data))),
		});
	} catch (error) {
		console.error("Items page data could not be loaded", error);
		return NextResponse.json(
			{ error: "Items page data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/items", "error") },
		);
	}
}

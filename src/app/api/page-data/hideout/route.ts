import { NextRequest, NextResponse } from "next/server";
import { isCompleteHideoutPageData } from "@/lib/query/page-data";
import { getHideoutPageData } from "@/server/queries/getHideoutPageData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/hideout");
	if (!modeParam.ok) return modeParam.response;
	const { mode } = modeParam;
	try {
		const data = await withPageRepository(mode, (repository) =>
			getHideoutPageData(mode, repository, { includePrices: false }),
		);
		return NextResponse.json(data, {
			headers: cacheHeaders("page-data/hideout", completeOr(isCompleteHideoutPageData(data))),
		});
	} catch (error) {
		console.error("Hideout page data could not be loaded", error);
		return NextResponse.json(
			{ error: "Hideout page data could not be loaded" },
			{ status: 503, headers: cacheHeaders("page-data/hideout", "error") },
		);
	}
}

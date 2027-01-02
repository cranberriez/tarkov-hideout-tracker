import { NextRequest, NextResponse } from "next/server";
import { getUploaderSummaryData } from "@/server/queries/getUploaderSummaryData";
import { withPageRepository } from "@/app/api/_lib/page-data-params";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "page-data/uploader");
	if (!modeParam.ok) return modeParam.response;
	try {
		return NextResponse.json(
			await withPageRepository(modeParam.mode, (repository) => getUploaderSummaryData(modeParam.mode, repository)),
			{
				headers: cacheHeaders("page-data/uploader", "complete"),
			},
		);
	} catch (error) {
		console.error("Uploader requirements could not be loaded", error);
		return NextResponse.json(
			{ error: "Hideout and quest requirements could not be loaded." },
			{
				status: 503,
				headers: cacheHeaders("page-data/uploader", "error"),
			},
		);
	}
}

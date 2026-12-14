import { NextRequest, NextResponse } from "next/server";
import { getCompletedItemsConversionView } from "@/server/db/shared-api-data";
import { readModeParam } from "@/app/api/_lib/mode-params";
import { cacheHeaders, completeOr } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const modeParam = readModeParam(request, "conversion/completed-items");
	if (!modeParam.ok) return modeParam.response;

	const payload = await getCompletedItemsConversionView(modeParam.mode);
	return NextResponse.json(payload, {
		headers: cacheHeaders(
			"conversion/completed-items",
			completeOr(Object.values(payload.errors).every((error) => error === null)),
		),
	});
}

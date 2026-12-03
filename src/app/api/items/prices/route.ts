import { NextRequest, NextResponse } from "next/server";
import { getItemPriceResponse } from "@/server/queries/getDeferredPrices";
import { parsePriceRequest } from "@/lib/query/price-contract";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest) {
	const input = parsePriceRequest(request.nextUrl.searchParams);
	if (!input)
		return NextResponse.json(
			{ error: "A supported mode and 1–200 item IDs or checklist/recipes scope are required" },
			{
				status: 400,
				headers: cacheHeaders("items/prices", "invalid"),
			},
		);
	try {
		return NextResponse.json(await getItemPriceResponse(input), {
			headers: cacheHeaders("items/prices", "complete"),
		});
	} catch {
		return NextResponse.json(
			{ error: "Prices could not be loaded. Retry the request." },
			{
				status: 503,
				headers: cacheHeaders("items/prices", "error"),
			},
		);
	}
}

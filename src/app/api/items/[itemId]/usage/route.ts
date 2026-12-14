import { NextRequest, NextResponse } from "next/server";
import { readItemRouteParams } from "@/app/api/_lib/item-params";
import { getItemUsageView } from "@/server/db/item-views";
import { itemDatabaseErrorResponse } from "@/app/api/_lib/route-errors";
import { cacheHeaders, completeOr, isCompleteItemView } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest, context: { params: Promise<{ itemId: string }> }) {
	const params = await readItemRouteParams(request, context, "items/usage");
	if (!params.ok) return params.response;
	const { mode, itemId } = params;

	try {
		const response = await getItemUsageView(mode, itemId, request.nextUrl.searchParams.get("prices") !== "none");
		return NextResponse.json(response, {
			headers: cacheHeaders("items/usage", completeOr(isCompleteItemView(response))),
		});
	} catch (error) {
		return itemDatabaseErrorResponse("items/usage", error, "Item usage is temporarily unavailable");
	}
}

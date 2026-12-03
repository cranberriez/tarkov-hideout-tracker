import { NextRequest, NextResponse } from "next/server";
import { readItemRouteParams } from "@/app/api/_lib/item-params";
import { getItemRelationsView } from "@/server/db/item-views";
import { itemDatabaseErrorResponse } from "@/app/api/_lib/route-errors";
import { cacheHeaders, completeOr, isCompleteItemView } from "@/app/api/_lib/cache-policy";

export async function GET(request: NextRequest, context: { params: Promise<{ itemId: string }> }) {
	const params = await readItemRouteParams(request, context, "items/relations");
	if (!params.ok) return params.response;
	const { mode, itemId } = params;

	try {
		const payload = await getItemRelationsView(mode, itemId, request.nextUrl.searchParams.get("prices") !== "none");
		return NextResponse.json(payload, {
			headers: cacheHeaders("items/relations", completeOr(isCompleteItemView(payload))),
		});
	} catch (error) {
		return itemDatabaseErrorResponse("items/relations", error, "Item relations are temporarily unavailable");
	}
}

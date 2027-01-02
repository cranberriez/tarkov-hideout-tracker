import { NextRequest, NextResponse } from "next/server";
import { readItemRouteParams } from "@/app/api/_lib/item-params";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { getCachedCatalogItems } from "@/server/db/catalog-cache";
import { withCatalogVersion } from "@/server/db/postgres-read";
import { fetchCachedJsonPriceHistory } from "@/server/prices/live-price-history";

export const revalidate = 7200;

export async function GET(request: NextRequest, context: { params: Promise<{ itemId: string }> }) {
	const params = await readItemRouteParams(request, context, "items/price-history");
	if (!params.ok) return params.response;
	const { mode, itemId } = params;

	try {
		// Only catalog items reach the provider; unknown IDs are answered locally and cached.
		const catalog = await withCatalogVersion(mode, (version) => getCachedCatalogItems(mode, version));
		if (!catalog.data[itemId]) {
			return NextResponse.json(
				{ error: "Price history is not available for this item" },
				{ status: 404, headers: cacheHeaders("items/price-history", "notFound") },
			);
		}
		const data = await fetchCachedJsonPriceHistory(mode, itemId);
		if (!data) {
			return NextResponse.json(
				{ error: "Price history is not available for this item" },
				{ status: 404, headers: cacheHeaders("items/price-history", "empty") },
			);
		}
		return NextResponse.json(
			{ data, fetchedAt: Date.now() },
			{ headers: cacheHeaders("items/price-history", "complete") },
		);
	} catch {
		return NextResponse.json(
			{ error: "Price history is temporarily unavailable" },
			{ status: 502, headers: cacheHeaders("items/price-history", "error") },
		);
	}
}

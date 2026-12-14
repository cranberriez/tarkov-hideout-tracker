import { NextRequest, NextResponse } from "next/server";
import { getMapExplorerData } from "@/server/services/map-explorer-data";
import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { readModeParam } from "@/app/api/_lib/mode-params";

const MAP_KEY = /^[a-z0-9-]{1,64}$/;

/** One map's tarkov.dev document (translated, loot categorised) and its name lookups, for the Maps explorer. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ mapKey: string }> }) {
	const mode = readModeParam(request, "maps/explorer");
	if (!mode.ok) return mode.response;
	const { mapKey } = await params;
	const notFound = { headers: cacheHeaders("maps/explorer", "notFound") };
	if (!MAP_KEY.test(mapKey)) return NextResponse.json({ error: "Unknown map" }, { status: 404, ...notFound });
	try {
		const payload = await getMapExplorerData(mode.mode, mapKey);
		if (!payload) return NextResponse.json({ error: "Unknown map" }, { status: 404, ...notFound });
		return NextResponse.json(payload, { headers: cacheHeaders("maps/explorer", "complete") });
	} catch (error) {
		console.error("Map explorer data failed", error);
		return NextResponse.json(
			{ error: "Map data is unavailable right now" },
			{ status: 502, headers: cacheHeaders("maps/explorer", "error") },
		);
	}
}

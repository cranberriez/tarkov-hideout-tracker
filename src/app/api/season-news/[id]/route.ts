import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import {
	deleteEntryRequest,
	getEntryRequest,
	patchEntryRequest,
	type NewsApiContext,
} from "@/server/season-news/api";
import { getNewsDb } from "@/server/season-news/connection";

/** One season news entry: read and edit with the agent token, delete with the admin token. Local only. */
export const dynamic = "force-dynamic";

const headers = cacheHeaders("season-news", "complete");
const ctx: NewsApiContext = { db: getNewsDb, respond: (status, body) => Response.json(body, { status, headers }) };

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
	return getEntryRequest(request, (await params).id, ctx);
}
export async function PATCH(request: Request, { params }: Params) {
	return patchEntryRequest(request, (await params).id, ctx);
}
export async function DELETE(request: Request, { params }: Params) {
	return deleteEntryRequest(request, (await params).id, ctx);
}

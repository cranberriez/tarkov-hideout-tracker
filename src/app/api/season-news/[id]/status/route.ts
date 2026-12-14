import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { setStatusRequest, type NewsApiContext } from "@/server/season-news/api";
import { getNewsDb } from "@/server/season-news/connection";

/**
 * Sets an entry's status, including `published` and `hidden`, which the agent token can never do. Needs
 * NEWS_ADMIN_TOKEN and answers 404 on a deployed site. Afterwards asks the production site to refresh.
 */
export const dynamic = "force-dynamic";

const headers = cacheHeaders("season-news/status", "complete");
const ctx: NewsApiContext = { db: getNewsDb, respond: (status, body) => Response.json(body, { status, headers }) };

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
	return setStatusRequest(request, (await params).id, ctx);
}

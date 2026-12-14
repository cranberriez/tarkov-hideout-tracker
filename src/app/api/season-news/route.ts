import { cacheHeaders } from "@/app/api/_lib/cache-policy";
import { createEntryRequest, listEntriesRequest, type NewsApiContext } from "@/server/season-news/api";
import { staticEntryIds } from "./static-ids";
import { getNewsDb } from "@/server/season-news/connection";

/**
 * Local-only authoring API for season news entries (agent token; draft and preview only). Answers 404 on
 * a deployed site; see src/server/season-news/access.ts.
 */
export const dynamic = "force-dynamic";

const headers = cacheHeaders("season-news", "complete");
const ctx: NewsApiContext = { db: getNewsDb, staticEntryIds, respond: (status, body) => Response.json(body, { status, headers }) };

export const GET = (request: Request) => listEntriesRequest(request, ctx);
export const POST = (request: Request) => createEntryRequest(request, ctx);

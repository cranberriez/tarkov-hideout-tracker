import "server-only";

import { revalidateNews } from "./revalidate-news.mjs";

export async function notifySiteOfNewsChange(
	env: Record<string, string | undefined> = process.env,
	fetchImpl: typeof fetch = fetch,
): Promise<"notified" | "disabled" | "failed"> {
	return revalidateNews(env, fetchImpl);
}

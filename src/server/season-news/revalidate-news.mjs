/**
 * Shared by the authoring server and the standalone publish CLI. A failed refresh
 * must not undo a saved edit or prevent the other deployment from refreshing.
 * @param {Record<string, string | undefined>} env
 * @param {typeof fetch} fetchImpl
 * @returns {Promise<"notified" | "disabled" | "failed">}
 */
export async function revalidateNews(env, fetchImpl) {
	const secret = env.REVALIDATE_SECRET?.trim();
	if (!secret) return "disabled";
	const extras = env.NEWS_EXTRA_REVALIDATE_URLS?.split(",") ?? [];
	const targets = new Set([env.SITE_REVALIDATE_URL, ...extras].map((url) => url?.trim()).filter(Boolean));
	if (!targets.size) return "disabled";

	const results = await Promise.all([...targets].map(async (url) => {
		let site;
		try {
			site = new URL(url).host;
			const response = await fetchImpl(url, {
				method: "POST",
				headers: { "content-type": "application/json", "x-revalidate-secret": secret },
				body: JSON.stringify({ scope: "season-news" }),
				redirect: "error",
				signal: AbortSignal.timeout(10_000),
			});
			if (response.ok) return true;
			console.warn(`[season-news] ${site} refresh failed (HTTP ${response.status})`);
		} catch {
			console.warn(`[season-news] ${site ?? "Invalid URL"} refresh failed`);
		}
		return false;
	}));
	return results.every(Boolean) ? "notified" : "failed";
}

import "server-only";

/**
 * After an entry is published or hidden, ask the site named by `SITE_REVALIDATE_URL` to refresh the news
 * pages through its existing `/api/internal/revalidate` route (`{ scope: "season-news" }`). A no-op when
 * `SITE_REVALIDATE_URL` and `REVALIDATE_SECRET` are not both set. Never throws: the status change is
 * already committed. Returns a short outcome for the caller to report.
 */
export async function notifySiteOfNewsChange(
	env: Record<string, string | undefined> = process.env,
	fetchImpl: typeof fetch = fetch,
): Promise<"notified" | "disabled" | "failed"> {
	const url = env.SITE_REVALIDATE_URL?.trim();
	const secret = env.REVALIDATE_SECRET?.trim();
	if (!url || !secret) return "disabled";
	try {
		const response = await fetchImpl(url, {
			method: "POST",
			headers: { "content-type": "application/json", "x-revalidate-secret": secret },
			body: JSON.stringify({ scope: "season-news" }),
			signal: AbortSignal.timeout(10_000),
		});
		return response.ok ? "notified" : "failed";
	} catch {
		return "failed";
	}
}

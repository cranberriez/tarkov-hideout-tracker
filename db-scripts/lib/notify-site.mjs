import path from "node:path";

/**
 * Tells the website to drop and refill the caches a CLI write just changed (`db:update`, price refresh,
 * discovery import), using the worker's own notifier so both paths behave the same: the revalidate call
 * first, then the warm call, with its retries. The site now keeps cached data for up to 24 h and learns
 * about writes only through this call, so a write that skips it is invisible until the cache expires.
 *
 * A no-op (one log line naming the missing variables) unless both SITE_REVALIDATE_URL and
 * REVALIDATE_SECRET are set in the script's environment. It never throws: the data is already committed.
 *
 * @param {string} projectRoot
 * @param {{ import: (path: string) => Promise<any> }} jiti
 * @param {{ mode: string, domains: string[] }[]} updates
 */
export async function notifySite(projectRoot, jiti, updates) {
	try {
		const { createSiteNotifier, loadRevalidateConfig } = await jiti.import(
			path.join(projectRoot, "market-analyzer/src/revalidate.ts"),
		);
		const notifier = createSiteNotifier(loadRevalidateConfig());
		for (const { mode, domains } of updates) notifier.notify(mode, domains);
		// One warm per mode, after all of its revalidate calls.
		notifier.warmPending();
		// A warm call can take up to a minute; wait for them like a finished worker `once` run does.
		await notifier.drain(100_000);
	} catch (error) {
		console.error(`Site cache notification failed: ${error instanceof Error ? error.message : String(error)}`);
	}
}

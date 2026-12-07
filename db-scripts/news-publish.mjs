import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadLocalEnv } from "./lib/config.mjs";

/**
 * pnpm run news:publish <id> [published|hidden|preview|draft]
 *
 * The admin path for season news entries, same effect as POST /api/season-news/<id>/status: sets the
 * status (default `published`) in NEWS_DATABASE_URL (else DATABASE_URL), then asks the site named by
 * SITE_REVALIDATE_URL to refresh the news pages when that and REVALIDATE_SECRET are both set. Logs the
 * target host first so a run against production is never a surprise.
 */
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATUSES = ["draft", "preview", "published", "hidden"];

async function main() {
	const [id, status = "published"] = process.argv.slice(2);
	if (!id || !STATUSES.includes(status)) throw new Error(`usage: news:publish <id> [${STATUSES.join("|")}]`);
	await loadLocalEnv(projectRoot);
	const connectionString = process.env.NEWS_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
	if (!connectionString) throw new Error("NEWS_DATABASE_URL or DATABASE_URL is required");
	console.log(`news:publish target=${new URL(connectionString).host} id=${id} status=${status}`);
	const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10_000 });
	await client.connect();
	try {
		const result = await client.query(
			`UPDATE season_news_entries
			 SET status = $2, updated_at = now(), published_at = CASE WHEN $2 = 'published' THEN now() ELSE published_at END
			 WHERE id = $1 RETURNING feed, status`,
			[id, status],
		);
		if (result.rowCount === 0) throw new Error(`no entry with id ${id}`);
		console.log(`${id} (${result.rows[0].feed}) is now ${result.rows[0].status}`);
	} finally {
		await client.end();
	}

	const url = process.env.SITE_REVALIDATE_URL?.trim();
	const secret = process.env.REVALIDATE_SECRET?.trim();
	if (!url || !secret) return console.log("revalidate-disabled: SITE_REVALIDATE_URL or REVALIDATE_SECRET not set");
	try {
		const response = await fetch(url, {
			method: "POST",
			headers: { "content-type": "application/json", "x-revalidate-secret": secret },
			body: JSON.stringify({ scope: "season-news" }),
			signal: AbortSignal.timeout(10_000),
		});
		console.log(`site revalidate ${response.ok ? "ok" : `failed (${response.status})`}`);
	} catch (error) {
		console.error(`site revalidate failed: ${error instanceof Error ? error.message : String(error)}`);
	}
}

main().catch((error) => {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
});

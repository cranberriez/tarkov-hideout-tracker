import "server-only";

import { unstable_cache } from "next/cache";
import type { PostgresDatabase } from "@/server/postgres/connection";
import { isNewsAuthoringEnabled } from "./access";
import { getNewsDb } from "./connection";
import { SEASON_NEWS_TAG } from "./tags";
import { readFeedEntries } from "./repository";
import { bodySchemaForFeed, type NewsStatus, type PreviewGroupBody, type SeasonNewsBody } from "./schemas";

export type FeedEntry<Body> = { id: string; date: string; preview: boolean; status: NewsStatus; endOfTheLine: boolean; body: Body };

type FeedOptions = { endOfTheLineOnly?: boolean };

/** Production shows `published` only; a local development server also shows `preview`. */
export function visibleStatuses(env: Record<string, string | undefined> = process.env): NewsStatus[] {
	return isNewsAuthoringEnabled(env) ? ["published", "preview"] : ["published"];
}

/**
 * The stored entries of one feed that this environment may show. Rows whose body no longer passes the feed
 * schema are skipped and logged. Throws on a database failure; `readFeedOrEmpty` is the page-facing wrapper.
 */
export async function readVisibleEntries<Body>(
	feed: string,
	db: PostgresDatabase,
	env: Record<string, string | undefined> = process.env,
	options: FeedOptions = {},
): Promise<FeedEntry<Body>[]> {
	const schema = bodySchemaForFeed(feed);
	const entries: FeedEntry<Body>[] = [];
	for (const row of await readFeedEntries(db, feed, visibleStatuses(env), options.endOfTheLineOnly)) {
		const body = schema.safeParse(row.body);
		if (!body.success) {
			console.error(`[season-news] skipped entry ${row.id}: body no longer matches the ${feed} schema`);
			continue;
		}
		entries.push({ id: row.id, date: row.date, preview: row.status !== "published", status: row.status, endOfTheLine: row.endOfTheLine, body: body.data as Body });
	}
	return entries;
}

const cachedPublished = (feed: string, options: FeedOptions = {}) =>
	unstable_cache(
		() => readVisibleEntries<unknown>(feed, getNewsDb(), { NODE_ENV: "production" }, options),
		[SEASON_NEWS_TAG, feed, options.endOfTheLineOnly ? "end-of-the-line" : "all"],
		{
			tags: [SEASON_NEWS_TAG],
			// Explicit hour (not the 24 h tag-driven lifetime): a missed notify catches up within the hour.
			revalidate: 3600,
		},
	);

/**
 * What the pages call. A read failure or a missing table never breaks the page: it logs and returns no
 * stored entries, so the page shows its static ones. A local development server reads uncached so a fresh
 * `preview` entry shows on reload; elsewhere the `published` read is cached under `SEASON_NEWS_TAG`.
 */
export async function readFeedOrEmpty<Body>(feed: string, options: FeedOptions = {}): Promise<FeedEntry<Body>[]> {
	try {
		if (isNewsAuthoringEnabled()) return await readVisibleEntries<Body>(feed, getNewsDb(), process.env, options);
		return (await cachedPublished(feed, options)()) as FeedEntry<Body>[];
	} catch (error) {
		console.error(`[season-news] ${feed} read failed, showing static entries: ${error instanceof Error ? error.message : String(error)}`);
		return [];
	}
}

/** Static entries first, then stored ones whose id is free, newest date first; ties keep static order. */
export function mergeEntries<T extends { id: string; date: string }>(staticEntries: readonly T[], stored: readonly T[]): T[] {
	const taken = new Set(staticEntries.map((entry) => entry.id));
	const merged = [...staticEntries, ...stored.filter((entry) => !taken.has(entry.id))];
	return merged.sort((first, second) => second.date.localeCompare(first.date));
}

export type { PreviewGroupBody, SeasonNewsBody };

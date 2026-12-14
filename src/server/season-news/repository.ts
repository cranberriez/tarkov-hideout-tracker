import "server-only";

import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { PostgresDatabase } from "@/server/postgres/connection";
import { seasonNewsEntries } from "@/server/postgres/schema";
import { NEWS_FEED_NEWS, type NewsStatus } from "./schemas";

const LIST_LIMIT = 500;

export type NewsEntryRow = typeof seasonNewsEntries.$inferSelect;

export async function listEntries(
	db: PostgresDatabase,
	filter: { feed?: string; status?: NewsStatus },
): Promise<NewsEntryRow[]> {
	const where = [filter.feed ? eq(seasonNewsEntries.feed, filter.feed) : undefined, filter.status ? eq(seasonNewsEntries.status, filter.status) : undefined].filter(
		(clause) => clause !== undefined,
	);
	const rows = await db
		.select()
		.from(seasonNewsEntries)
		.where(where.length ? and(...where) : undefined)
		.orderBy(desc(seasonNewsEntries.date), asc(seasonNewsEntries.id))
		.limit(LIST_LIMIT);
	if (rows.length === LIST_LIMIT) console.warn(`[season-news] list hit its ${LIST_LIMIT} entry cap; older entries are not shown`);
	return rows;
}

export async function getEntry(db: PostgresDatabase, id: string): Promise<NewsEntryRow | null> {
	return (await db.select().from(seasonNewsEntries).where(eq(seasonNewsEntries.id, id)).limit(1))[0] ?? null;
}

/** Inserts a new entry; null when the id is taken (the agent edits instead of duplicating). */
export async function insertEntry(
	db: PostgresDatabase,
	entry: { id: string; feed: string; date: string; status: "draft" | "preview"; endOfTheLine?: boolean; body: unknown; createdBy: string },
): Promise<NewsEntryRow | null> {
	const rows = await db.insert(seasonNewsEntries).values(entry).onConflictDoNothing().returning();
	return rows[0] ?? null;
}

export async function updateEntry(
	db: PostgresDatabase,
	id: string,
	changes: { date?: string; status?: NewsStatus; endOfTheLine?: boolean; body?: unknown },
	/** When set, the UPDATE only matches a row currently in one of these statuses (the agent's race guard). */
	onlyWhenStatusIn?: readonly NewsStatus[],
): Promise<NewsEntryRow | null> {
	const publishing = changes.status === "published" ? { publishedAt: new Date() } : {};
	const rows = await db
		.update(seasonNewsEntries)
		.set({ ...changes, ...publishing, updatedAt: new Date() })
		.where(and(
			eq(seasonNewsEntries.id, id),
			changes.endOfTheLine !== undefined ? eq(seasonNewsEntries.feed, NEWS_FEED_NEWS) : undefined,
			onlyWhenStatusIn ? inArray(seasonNewsEntries.status, [...onlyWhenStatusIn]) : undefined,
		))
		.returning();
	return rows[0] ?? null;
}

export async function deleteEntry(db: PostgresDatabase, id: string): Promise<boolean> {
	return (await db.delete(seasonNewsEntries).where(eq(seasonNewsEntries.id, id)).returning({ id: seasonNewsEntries.id })).length > 0;
}

/** Entries of one feed in the given statuses, newest first. */
export async function readFeedEntries(
	db: PostgresDatabase,
	feed: string,
	statuses: readonly NewsStatus[],
	endOfTheLineOnly = false,
): Promise<NewsEntryRow[]> {
	return db
		.select()
		.from(seasonNewsEntries)
		.where(and(eq(seasonNewsEntries.feed, feed), inArray(seasonNewsEntries.status, statuses), endOfTheLineOnly ? eq(seasonNewsEntries.endOfTheLine, true) : undefined))
		.orderBy(desc(seasonNewsEntries.date), asc(seasonNewsEntries.id));
}

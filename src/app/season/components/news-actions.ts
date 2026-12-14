"use server";

import { revalidatePath } from "next/cache";
import { editEntryLocally, type LocalEntryResult } from "@/server/season-news/api";
import { getNewsDb } from "@/server/season-news/connection";
import { SEASON_NEWS_PATHS } from "@/server/season-news/tags";

async function edit(id: string, change: { status: string } | { endOfTheLine: boolean }): Promise<LocalEntryResult> {
	const result = await editEntryLocally(id, change, { db: getNewsDb });
	if (result.ok) for (const path of SEASON_NEWS_PATHS) revalidatePath(path);
	return result;
}

export async function setEntryStatusAction(id: string, status: string) {
	return edit(id, { status });
}

export async function setEndOfTheLineAction(id: string, endOfTheLine: boolean) {
	return edit(id, { endOfTheLine });
}

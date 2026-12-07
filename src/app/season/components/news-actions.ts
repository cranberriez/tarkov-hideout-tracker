"use server";

import { revalidatePath } from "next/cache";
import { setStatusLocally, type LocalStatusResult } from "@/server/season-news/api";
import { getNewsDb } from "@/server/season-news/connection";

/**
 * Server action behind the local Publish/Hide buttons. Action endpoints exist in production builds, so
 * `setStatusLocally` re-checks the dev-only predicate and refuses anywhere else.
 */
export async function setEntryStatusAction(id: string, status: string): Promise<LocalStatusResult> {
	const result = await setStatusLocally(id, status, { db: getNewsDb });
	if (result.ok) {
		revalidatePath("/season/2/news");
		revalidatePath("/season/preview/end-of-the-line");
	}
	return result;
}

import { queryOptions } from "@tanstack/react-query";
import { localPreview, previewCatalog } from "../catalog/preview";
import type { TarkovJsonGameMode } from "../game-mode";
import type { QuestProgressData } from "../../types/quest-workspace";
import { cacheQuestScope, readQuestProgress } from "./quest-progress-cache";
import { PAGE_DATA_STALE_TIME, retryMissingIndex } from "./page-data";
import { fetchJson, requireComplete } from "./request";
import { gameDataKey } from "./scope";

export function questProgressQueryOptions(
	mode: TarkovJsonGameMode,
	rootId: string,
	devQuery: string | null,
	version?: string,
) {
	return queryOptions({
		queryKey: gameDataKey(mode, "quest-progress", devQuery, "v2", rootId, version),
		queryFn: async ({ signal, client }): Promise<QuestProgressData> => {
			if (!localPreview && version && !devQuery) {
				const rows = await readQuestProgress(mode, version, rootId);
				if (rows) return { rootId, rows, catalogVersion: version, error: null };
			}
			const params = new URLSearchParams({ mode, rootId, format: "progress-v2" });
			if (version) params.set("version", version);
			if (devQuery) params.set("q", devQuery);
			const data = requireComplete(
				localPreview
					? await (await import("../catalog/quests")).progress(await previewCatalog(client, mode), rootId, devQuery)
					: await fetchJson<QuestProgressData>("/api/page-data/quests?" + params, { signal }),
				(data) => data.rootId === rootId && !data.error && !!data.rows?.some((row) => row.id === rootId),
				"Quest connections unavailable.",
			);
			if (!localPreview && !devQuery && data.catalogVersion && data.rows)
				void cacheQuestScope(mode, data.catalogVersion, rootId, data.rows);
			return data;
		},
		staleTime: PAGE_DATA_STALE_TIME,
		retry: retryMissingIndex,
		retryDelay: 250,
		meta: { retentionGroup: "page-data", inactiveQueryLimit: 12 },
	});
}

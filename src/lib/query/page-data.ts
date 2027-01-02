import type { LocalCatalog } from "../catalog/local";
import { localPreview, previewCatalog } from "../catalog/preview";
import { queryOptions } from "@tanstack/react-query";
import type { TarkovJsonGameMode } from "../game-mode";
import { PartialDataError, fetchJson, requireComplete } from "./request";
import { gameDataKey } from "./scope";
import type { QuestPreviewItems, QuestWorkspaceIndexData } from "../../types/quest-workspace";
import type {
	HideoutPageData,
	HigherLowerPageData,
	TraderAlibiPageData,
	ItemChecklistPageData,
	KappaChecklistPageData,
	MarketPageData,
	ProfitPageData,
	QuestWorkspacePageData,
} from "../../types/contracts";

export const PAGE_DATA_STALE_TIME = 5 * 60 * 1000;

export function isCompleteHideoutPageData(data: HideoutPageData) {
	return Boolean(data.stations && data.items && !data.errors.stations && !data.errors.items);
}

export function isCompleteItemChecklistPageData(data: ItemChecklistPageData) {
	return Boolean(data.stations && data.items && !data.errors.stations && !data.errors.items && !data.errors.quests);
}

export function isCompleteQuestWorkspacePageData(
	data: Pick<QuestWorkspacePageData, "items" | "errors"> & { quests: readonly unknown[] | null },
) {
	return Boolean(data.quests && data.items && !data.errors.quests && !data.errors.items);
}

export function isCompleteKappaChecklistPageData(data: KappaChecklistPageData) {
	return Boolean(data.collectorQuest && !data.errors.quests && !data.errors.items);
}

export function isCompleteProfitPageData(data: ProfitPageData) {
	return Boolean(data.items && Object.values(data.errors).every((error) => error === null));
}

/** Malformed rows are left out and reported, so only a missing analytics schema is incomplete. */
export function isCompleteMarketPageData(data: MarketPageData) {
	return data.error === null && data.invalidCount === 0;
}

function pageQueryOptions<T>(
	mode: TarkovJsonGameMode,
	domain: string,
	path: string,
	complete: (data: T) => boolean,
	project: (catalog: LocalCatalog) => Promise<T>,
	parts: readonly unknown[] = [],
) {
	return queryOptions({
		queryKey: gameDataKey(mode, domain, ...parts),
		queryFn: async ({ signal, client }) =>
			requireComplete(
				localPreview ? await project(await previewCatalog(client, mode)) : await fetchJson<T>(path, { signal }),
				complete,
				"Some page data is unavailable.",
			),
		staleTime: PAGE_DATA_STALE_TIME,
		retry: false,
		meta: { retentionGroup: "page-data", inactiveQueryLimit: 12 },
	});
}

export function hideoutPageQueryOptions(mode: TarkovJsonGameMode) {
	return pageQueryOptions<HideoutPageData>(
		mode,
		"hideout-page",
		`/api/page-data/hideout?mode=${mode}`,
		isCompleteHideoutPageData,
		async (catalog) => (await import("../catalog/hideout")).hideout(catalog),
	);
}

export function stationDetailQueryOptions(mode: TarkovJsonGameMode, stationId: string) {
	return pageQueryOptions<HideoutPageData>(
		mode,
		"station-detail",
		`/api/page-data/station?${new URLSearchParams({ mode, stationId })}`,
		isCompleteHideoutPageData,
		async (catalog) => (await import("../catalog/hideout")).hideout(catalog, stationId),
		[stationId],
	);
}

export function stationRecipeQueryOptions(mode: TarkovJsonGameMode, stationId: string) {
	return pageQueryOptions<ProfitPageData>(
		mode,
		"station-recipes",
		`/api/page-data/station?${new URLSearchParams({ mode, stationId, view: "recipes" })}`,
		isCompleteProfitPageData,
		async (catalog) => (await import("../catalog/hideout")).recipes(catalog, stationId),
		[stationId],
	);
}

export function itemChecklistPageQueryOptions(mode: TarkovJsonGameMode) {
	return pageQueryOptions<ItemChecklistPageData>(
		mode,
		"items-page",
		`/api/page-data/items?mode=${mode}`,
		isCompleteItemChecklistPageData,
		async (catalog) =>
			(await import("../catalog/getItemChecklistPageData")).getItemChecklistPageData(mode, catalog.repo, {
				includePrices: false,
			}),
	);
}

// A closing catalog-version check can invalidate the cached version. A new request
// acquires a fresh repository for the same mode, including for the parallel preview read.
export function retryMissingIndex(failures: number, error: Error) {
	if (failures || !(error instanceof PartialDataError)) return false;
	return error.payload?.retryable === true;
}

export function questWorkspacePageQueryOptions(mode: TarkovJsonGameMode, devQuery: string | null = null) {
	const format = "index-v8";
	const params = new URLSearchParams({ mode, format });
	if (devQuery) params.set("q", devQuery);
	return {
		...pageQueryOptions<QuestWorkspaceIndexData>(
			mode,
			"quests-page",
			`/api/page-data/quests?${params}`,
			isCompleteQuestWorkspaceIndex,
			async (catalog) => (await import("../catalog/quests")).workspace(catalog, devQuery),
			[devQuery, format],
		),
		retry: retryMissingIndex,
		retryDelay: 250,
	};
}

export function questPreviewItemsQueryOptions(mode: TarkovJsonGameMode, devQuery: string | null) {
	const params = new URLSearchParams({ mode });
	if (devQuery) params.set("q", devQuery);
	return {
		...pageQueryOptions<QuestPreviewItems>(
			mode,
			"quest-preview-items",
			`/api/page-data/quests/items?${params}`,
			(data) => !data.error,
			async (catalog) => (await import("../catalog/quests")).previewItems(catalog, devQuery),
			[devQuery],
		),
		retry: retryMissingIndex,
		retryDelay: 250,
	};
}

export function isCompleteQuestWorkspaceIndex(data: QuestWorkspaceIndexData) {
	return data.quests !== null && !data.error;
}

export function kappaChecklistPageQueryOptions(mode: TarkovJsonGameMode) {
	return pageQueryOptions<KappaChecklistPageData>(
		mode,
		"kappa-page",
		`/api/page-data/kappa?mode=${mode}`,
		isCompleteKappaChecklistPageData,
		async (catalog) =>
			(await import("../catalog/getKappaChecklistPageData")).getKappaChecklistPageData(mode, catalog.repo, {
				includePrices: false,
			}),
	);
}

export function profitPageQueryOptions(mode: TarkovJsonGameMode) {
	return pageQueryOptions<ProfitPageData>(
		mode,
		"recipes-crafts-barters",
		`/api/page-data/profit?mode=${mode}&prices=none`,
		isCompleteProfitPageData,
		async (catalog) => (await import("../catalog/hideout")).profit(catalog),
		["unpriced-v1"],
	);
}

/** The market page renders its explicit partial states itself, so the payload is never rejected. */
export function marketPageQueryOptions(mode: TarkovJsonGameMode) {
	return queryOptions({
		queryKey: gameDataKey(mode, "market-page"),
		queryFn: async ({ signal, client }): Promise<MarketPageData> => {
			if (localPreview) {
				const { market } = await previewCatalog(client, mode);
				return { mode, items: market.analytics, latestRun: market.latestRun, invalidCount: 0, error: null };
			}
			return fetchJson<MarketPageData>(`/api/page-data/market?mode=${mode}`, { signal });
		},
		staleTime: PAGE_DATA_STALE_TIME,
		meta: { retentionGroup: "page-data", inactiveQueryLimit: 12 },
	});
}

/** Like the market page, the game renders a missing analytics schema itself. */
export function higherLowerQueryOptions(mode: TarkovJsonGameMode) {
	return queryOptions({
		queryKey: gameDataKey(mode, "higher-lower"),
		queryFn: async ({ signal, client }) =>
			localPreview
				? (await import("../catalog/games")).higherLower((await previewCatalog(client, mode)).snapshot)
				: fetchJson<HigherLowerPageData>(`/api/page-data/games/higher-lower?mode=${mode}`, { signal }),
		staleTime: PAGE_DATA_STALE_TIME,
		meta: { retentionGroup: "page-data", inactiveQueryLimit: 12 },
	});
}

export function traderAlibiQueryOptions(mode: TarkovJsonGameMode) {
	return queryOptions({
		queryKey: gameDataKey(mode, "trader-alibi"),
		queryFn: async ({ signal, client }) =>
			localPreview
				? (await import("../catalog/games")).traderAlibi((await previewCatalog(client, mode)).snapshot)
				: fetchJson<TraderAlibiPageData>(`/api/page-data/games/trader-alibi?mode=${mode}`, { signal }),
		staleTime: PAGE_DATA_STALE_TIME,
		meta: { retentionGroup: "page-data", inactiveQueryLimit: 12 },
	});
}

export function pageDataFromQuery<T>(data: T | undefined, error: Error | null, fallbackData: T | null): T | null {
	return error instanceof PartialDataError ? (error.payload as T) : (data ?? fallbackData);
}

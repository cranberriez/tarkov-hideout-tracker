import { stationGraph } from "./station-graph";
import { catalogUrl } from "./preview";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Snapshot } from "../../../catalog-generator/src/model";
import type { TarkovDataRepository } from "../../types/catalog-repository";
import type { TarkovJsonGameMode } from "../game-mode";
import { gameDataKey } from "../query/scope";
import { fetchJson } from "../query/request";
import { buildSearchManifest } from "../search/build-manifest";
import { getItemRelationsData } from "./getItemRelationsData";
import { getItemUsageData } from "./getItemUsageData";
import { getItemAcquisitionTreeData } from "./getItemAcquisitionTreeData";
import { getUploaderSummaryData } from "./getUploaderSummaryData";

function lookup<T extends { id: string }>(rows: T[]) {
	const entries = new Map(rows.map((row) => [row.id, row]));
	return (ids: readonly string[]) =>
		Object.fromEntries(
			ids.flatMap((id) => {
				const row = entries.get(id);
				return row ? [[id, row] as const] : [];
			}),
		);
}

export function indexSnapshot(snapshot: Snapshot, mode: TarkovJsonGameMode) {
	const { market, updatedAt, items, quests, stations, crafts, barters, traders, version } = snapshot;
	if (
		snapshot.format !== 1 ||
		!version ||
		snapshot.mode !== mode ||
		market?.mode !== mode ||
		market.version !== version
	)
		throw new Error("Catalog version or mode mismatch");
	if (
		![items, stations, traders, quests, crafts, barters].every(
			(rows) => Array.isArray(rows) && rows.length && new Set(rows.map((row) => row.id)).size === rows.length,
		) ||
		!market.offers ||
		!market.prices ||
		items.some((i) => !Object.hasOwn(market.prices, i.id))
	)
		throw new Error("Incomplete catalog");
	const summaries = lookup(items);
	const domain = (updatedAt: number) => ({ available: true, updatedAt, diagnostics: null, error: null });
	const byItem = lookup(items.map((item) => ({ ...item, buyFromTrader: market.offers[item.id] ?? [] })));
	const byQuest = lookup(quests),
		byTrader = lookup(traders),
		byStation = lookup(stations);
	const result = <T>(requested: TarkovJsonGameMode, data: T, updatedAt: number) => {
		if (requested !== mode) throw new Error("Catalog mode mismatch");
		return { data, updatedAt };
	};
	const repo: TarkovDataRepository = {
		items: {
			getByIds: async (requested, ids, options) =>
				result(requested, options?.includeOffers === false ? summaries(ids) : byItem(ids), updatedAt.items),
		},
		hideout: { getStations: async (requested) => result(requested, stations, updatedAt.stations) },
		traders: {
			getAll: async (requested) => result(requested, traders, updatedAt.traders),
			getByIds: async (requested, ids) => result(requested, byTrader(ids), updatedAt.traders),
		},
		quests: {
			getIndexSource: async (requested) => result(requested, quests, updatedAt.quests),
			getAll: async (requested) => result(requested, quests, updatedAt.quests),
			getByIds: async (requested, ids) => result(requested, byQuest(ids), updatedAt.quests),
		},
		recipes: {
			getForStation: async (requested, stationId, extraItemIds) => {
				if (requested !== mode) throw new Error("Catalog mode mismatch");
				return stationGraph(snapshot, stationId, extraItemIds);
			},
			getCrafts: async (requested) => result(requested, crafts, updatedAt.crafts),
			getBarters: async (requested) => result(requested, barters, updatedAt.barters),
		},
		prices: {
			getCurrent: async (requested, ids) =>
				result(
					requested,
					Object.fromEntries(ids.filter((id) => Object.hasOwn(market.prices, id)).map((id) => [id, market.prices[id]])),
					market.pricesUpdatedAt ?? 0,
				),
			getHistory: async () => {
				throw new Error("History is unavailable in local snapshots");
			},
		},
	};
	const search = { ...buildSearchManifest(mode, items, quests, traders), releaseId: version };
	return {
		mode,
		repo,
		item: (id: string) => {
			const found = summaries([id]);
			return Object.hasOwn(found, id) ? found[id] : null;
		},
		status: {
			mode,
			releaseId: version,
			stations: domain(updatedAt.stations),
			items: domain(updatedAt.items),
			quests: domain(updatedAt.quests),
			crafts: domain(updatedAt.crafts),
			barters: domain(updatedAt.barters),
			prices: { changedAt: market.pricesUpdatedAt, checkedAt: null, error: null },
		},
		version,
		search,
		market,
		counts: { items: items.length, quests: quests.length, recipes: crafts.length + barters.length },
		requirements: () => getUploaderSummaryData(mode, repo),
		async view(domain: "relations" | "usage" | "acquisition", id: string) {
			if (!Object.hasOwn(byItem([id]), id)) throw new Error("Unknown catalog item");
			if (domain === "relations") return getItemRelationsData(id, mode, repo);
			if (domain === "usage") return getItemUsageData(id, mode, repo);
			const tree = await getItemAcquisitionTreeData(id, mode, repo);
			return {
				...tree,
				tradersById: byTrader(tree.barters.map((b) => b.traderId)),
				stationsById: byStation(tree.crafts.map((c) => c.stationId)),
				taskUnlocksById: byQuest(
					[...tree.barters, ...tree.crafts].flatMap((r) => (r.taskUnlockId ? [r.taskUnlockId] : [])),
				),
			};
		},
	};
}

export type LocalCatalog = ReturnType<typeof indexSnapshot>;

export function catalogOptions(mode: TarkovJsonGameMode) {
	return queryOptions({
		queryKey: gameDataKey(mode, "local-catalog"),
		staleTime: Infinity,
		gcTime: Infinity,
		retry: false,
		queryFn: async ({ signal }) => {
			const start = performance.now();
			const data = await fetchJson<Snapshot>(catalogUrl(mode), { signal });
			const catalog = indexSnapshot(data, mode);
			return { ...catalog, loadMs: Math.round(performance.now() - start) };
		},
	});
}
export function loadCatalog(client: QueryClient, mode: TarkovJsonGameMode) {
	return client.fetchQuery(catalogOptions(mode));
}

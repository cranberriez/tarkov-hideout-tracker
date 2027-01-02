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
	const byItem = lookup(items.map((item) => ({ ...item, buyFromTrader: market.offers[item.id] ?? [] })));
	const byQuest = lookup(quests),
		byTrader = lookup(traders),
		byStation = lookup(stations);
	const result = <T>(data: T, updatedAt: number) => ({ data, updatedAt });
	const repo: TarkovDataRepository = {
		items: { getByIds: async (_, ids) => result(byItem(ids), updatedAt.items) },
		hideout: { getStations: async () => result(stations, updatedAt.stations) },
		traders: {
			getAll: async () => result(traders, updatedAt.traders),
			getByIds: async (_, ids) => result(byTrader(ids), updatedAt.traders),
		},
		quests: {
			getAll: async () => result(quests, updatedAt.quests),
			getByIds: async (_, ids) => result(byQuest(ids), updatedAt.quests),
		},
		recipes: {
			getCrafts: async () => result(crafts, updatedAt.crafts),
			getBarters: async () => result(barters, updatedAt.barters),
		},
		prices: {
			getCurrent: async (_, ids) =>
				result(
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
		version,
		search,
		market,
		counts: { items: items.length, quests: quests.length, recipes: crafts.length + barters.length },
		requirements: () => getUploaderSummaryData(mode, repo),
		async view(domain: "relations" | "usage" | "acquisition", id: string) {
			if (!byItem([id])[id]) throw new Error("Unknown catalog item");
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

export function catalogOptions(mode: TarkovJsonGameMode) {
	return queryOptions({
		queryKey: gameDataKey(mode, "local-catalog"),
		staleTime: Infinity,
		gcTime: Infinity,
		retry: false,
		queryFn: async ({ signal }) => {
			const start = performance.now();
			const data = await fetchJson<Snapshot>("/api/dev/catalog?mode=" + mode, { signal });
			const catalog = indexSnapshot(data, mode);
			return { ...catalog, loadMs: Math.round(performance.now() - start) };
		},
	});
}
export function loadCatalog(client: QueryClient, mode: TarkovJsonGameMode) {
	return client.fetchQuery(catalogOptions(mode));
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { decideSurplus, unitSellValue } from "../../uploader/decision-model";
import { useItemPrices } from "../useItemPrices";
import { ModeLink } from "@/components/core/ModeLink";
import { PackageOpen, Plus, ScanSearch } from "lucide-react";
import { DataLoadError, DataQueryRetryProvider } from "@/components/core/DataLoadError";
import { RouteLoader } from "@/components/core/RouteLoader";
import { toTarkovJsonGameMode, type TarkovJsonGameMode } from "@/lib/game-mode";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { useSearchManifest } from "@/lib/search/useSearchManifest";
import { useUIStore } from "@/lib/stores/useUIStore";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useStoredProfitValue } from "@/features/profit-pages/useStoredProfitValue";
import {
	INVENTORY_OPTIONS_KEY,
	parseInventoryOptions,
	updateInventoryOptions,
	type InventoryOptions,
} from "./inventory-options";
import { useInventoryTools } from "./InventoryTools";
import { InventoryToolbar } from "./InventoryToolbar";

import type { ItemSummary } from "@/types/items";
import { buildItemDemand } from "../demand/item-demand-model";
import { useDemandRequirements } from "../demand/useDemandRequirements";
import {
	buildInventoryRows,
	filterAndSortInventoryRows,
	inventoryDemandStacks,
	inventorySplits,
	inventoryTiles,
} from "./inventory-model";
import { InventoryGrid } from "./InventoryGrid";
import { InventoryRow } from "./InventoryRow";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";

export function InventoryClientPage({ dataMode }: { dataMode: TarkovJsonGameMode }) {
	const hydrated = useUserStoreHydrated();
	const gameMode = useUserStore((state) => state.gameMode);
	const profileScope = useProfileStorageScope(gameMode);
	if (!hydrated) return <RouteLoader page="items" title="Inventory" />;
	// Rows kept at zero belong to one character's visit, including past seasons.
	if (dataMode !== toTarkovJsonGameMode(gameMode)) return null;
	return <InventoryView key={profileScope} mode={dataMode} />;
}

function InventoryView({ mode }: { mode: TarkovJsonGameMode }) {
	const manifest = useSearchManifest(mode, true);
	const itemCounts = useUserStore((state) => state.itemCounts);
	const addItemCounts = useUserStore((state) => state.addItemCounts);
	const openItemDetail = useUIStore((state) => state.openItemDetail);
	const setQuickAddOpen = useUIStore((state) => state.setQuickAddOpen);
	const [keptIds, setKeptIds] = useState<ReadonlySet<string>>(() => new Set());
	const [raw, write] = useStoredProfitValue(INVENTORY_OPTIONS_KEY);
	const options = useMemo(() => parseInventoryOptions(raw), [raw]);
	const update = (patch: Partial<InventoryOptions>) => write((current) => updateInventoryOptions(current, patch));
	const { grid, needed, hideSell, separate, sort, ascending } = options;
	const [query, setQuery] = useState("");
	const [orderValues, setOrderValues] = useState<ReadonlyMap<string, number> | undefined>();
	const [orderCounts, setOrderCounts] = useState(itemCounts);

	const itemsById = useMemo(
		() => new Map<string, ItemSummary>((manifest.data?.items ?? []).map((item) => [item.id, item])),
		[manifest.data],
	);
	const rows = useMemo(() => buildInventoryRows(itemCounts, keptIds, itemsById), [itemCounts, keptIds, itemsById]);
	const visibleRows = useMemo(
		() => filterAndSortInventoryRows(rows, query, sort, orderCounts, orderValues, ascending),
		[rows, query, sort, orderCounts, orderValues, ascending],
	);
	const requirements = useDemandRequirements();
	const priceIds = useMemo(
		() => rows.filter((row) => row.item && (row.fir > 0 || row.nonFir > 0)).map((row) => row.id),
		[rows],
	);
	const prices = useItemPrices(mode, priceIds);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 60_000);
		return () => window.clearInterval(timer);
	}, []);
	// The inventory is the pool itself, so nothing else is owned ahead of it.
	const demand = useMemo(
		() =>
			requirements.query.data && !requirements.query.error && manifest.data
				? buildItemDemand(
						inventoryDemandStacks(rows),
						manifest.data.items,
						requirements.query.data,
						requirements.profile,
						{},
						(id) => unitSellValue(prices.prices[id]),
						requirements.kappa,
					)
				: null,
		[
			rows,
			manifest.data,
			requirements.query.data,
			requirements.query.error,
			requirements.profile,
			requirements.kappa,
			prices.prices,
		],
	);
	// Prices can change which accepted item fills an any-of hand-in.
	const waitingForPrices = priceIds.some((id) => prices.states[id] === "pending");
	// A restored price sort needs a fresh snapshot for this profile, after its first batch resolves.
	const snapshotValues = () => new Map(priceIds.map((id) => [id, unitSellValue(prices.prices[id]) ?? 0]));
	if (sort === "value" && !orderValues && priceIds.length > 0 && !waitingForPrices) setOrderValues(snapshotValues());
	const splits = useMemo(
		() => (demand && !waitingForPrices ? inventorySplits(demand.rows) : null),
		[demand, waitingForPrices],
	);
	const tiles = useMemo(
		() =>
			visibleRows.flatMap((row) =>
				inventoryTiles(
					row,
					splits?.get(row.id),
					decideSurplus(prices.prices[row.id], prices.states[row.id], now),
					grid && separate,
					hideSell,
				),
			),
		[visibleRows, splits, prices.prices, prices.states, now, grid, separate, hideSell],
	);
	const tools = useInventoryTools(tiles, (id) =>
		setKeptIds((previous) => {
			const next = new Set(previous);
			if (id) next.delete(id);
			else next.clear();
			return next;
		}),
	);
	const totalCount = rows.reduce((sum, row) => sum + row.fir + row.nonFir, 0);

	const setCount = (itemId: string, key: "fir" | "nonFir", value: number) => {
		const current = itemCounts[itemId] ?? { have: 0, haveFir: 0 };
		const delta = value - (key === "fir" ? current.haveFir : current.have);
		if (!delta) return;
		if (!keptIds.has(itemId)) setKeptIds(new Set(keptIds).add(itemId));
		addItemCounts(itemId, key === "fir" ? 0 : delta, key === "fir" ? delta : 0);
	};

	if (!manifest.data && !manifest.error) return <RouteLoader page="items" title="Inventory" />;

	return (
		<main className="container mx-auto px-6 py-8">
			<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-3xl font-bold tracking-tight text-foreground">INVENTORY</h1>
					{manifest.data && rows.length > 0 && (
						<p className="mt-1 text-sm text-muted-foreground">
							{rows.length.toLocaleString("en-US")} item {rows.length === 1 ? "type" : "types"} (
							{totalCount.toLocaleString("en-US")} total)
						</p>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<ModeLink
						href="/uploader"
						className="inline-flex h-10 items-center justify-center gap-2 rounded border border-highlight/10 bg-shadow/40 px-3 text-sm font-semibold text-foreground hover:border-brand/50"
					>
						<ScanSearch size={16} aria-hidden="true" />
						Scan screenshot
						<span className="rounded-sm border border-brand/40 bg-brand/10 px-1.5 py-px text-[10px] uppercase tracking-wide text-brand">
							Beta
						</span>
					</ModeLink>
					<button
						type="button"
						onClick={() => setQuickAddOpen(true)}
						className="inline-flex h-10 items-center justify-center gap-2 rounded bg-brand px-3 text-sm font-semibold text-inverse hover:bg-brand-hover"
					>
						<Plus size={16} />
						Add items
					</button>
				</div>
			</div>

			{manifest.data && (
				<InventoryToolbar
					tools={tools.controls}
					options={options}
					update={update}
					query={query}
					onQuery={setQuery}
					waiting={waitingForPrices}
					onSort={(value) => {
						update({ sort: value, ascending: value === sort ? !ascending : value === "name" });
						setOrderCounts(itemCounts);
						setOrderValues(value === "value" ? snapshotValues() : undefined);
					}}
				/>
			)}
			{!manifest.data ? (
				<DataQueryRetryProvider retry={() => void manifest.retry()}>
					<DataLoadError
						title="Item data is unavailable"
						messages={[manifest.error?.message ?? "Item data could not be loaded."]}
					/>
				</DataQueryRetryProvider>
			) : rows.length === 0 && !(grid && needed) ? (
				<div className="rounded-md border border-dashed border-highlight/20 px-6 py-12 text-center">
					<PackageOpen size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
					<p className="mt-3 font-medium text-foreground">Your inventory is empty</p>
					<p className="mt-1 text-sm text-muted-foreground">
						Items you add from raids will show up here, or{" "}
						<ModeLink href="/uploader" className="text-brand underline-offset-2 hover:underline">
							scan a stash screenshot
						</ModeLink>
						.
					</p>
				</div>
			) : (
				<>
					{!requirements.query.error && !splits && priceIds.length > 0 && (
						<p role="status" className="mb-3 text-xs text-muted-foreground">
							Checking item requirements and prices…
						</p>
					)}
					{requirements.query.error && (
						<p role="alert" className="mb-3 text-xs text-warning">
							Hideout and quest uses could not be loaded.{" "}
							<button
								type="button"
								onClick={() => void requirements.query.refetch()}
								className="underline underline-offset-2 hover:text-foreground"
							>
								Retry
							</button>
						</p>
					)}
					{prices.state === "error" && (
						<p role="alert" className="mb-3 text-xs text-warning">
							Some prices failed to load. Surplus items without prices default to Sell.{" "}
							<button type="button" className="underline" onClick={() => void prices.refresh()}>
								Retry prices
							</button>
						</p>
					)}
					{grid ? (
						<InventoryGrid
							onRemove={tools.onRemove}
							mode={mode}
							tiles={tiles}
							owned={rows}
							query={query}
							options={options}
							needs={demand?.needs}
							prices={prices}
							onOpen={openItemDetail}
						/>
					) : tiles.length === 0 ? (
						<p role="status" className="px-6 py-10 text-center text-sm text-muted-foreground">
							No inventory items match these filters.
						</p>
					) : (
						<ul className="space-y-2">
							{tiles.map((tile) => {
								const { row } = tile;
								return (
									<InventoryRow
										stackKey={tile.key}
										onRemove={tools.onRemove ? () => tools.onRemove?.(tile) : undefined}
										key={row.id}
										row={row}
										onSetCount={(key, value) => setCount(row.id, key, value)}
										onOpenItem={row.item ? () => openItemDetail(row.item!) : undefined}
										reasons={demand ? (demand.needs.get(row.id)?.reasons ?? []) : undefined}
									/>
								);
							})}
						</ul>
					)}
				</>
			)}
		</main>
	);
}

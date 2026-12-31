"use client";

import { useEffect, useMemo, useState } from "react";
import { decideSurplus, unitSellValue } from "../../uploader/decision-model";
import { useItemPrices } from "../useItemPrices";
import { ModeLink } from "@/components/core/ModeLink";
import { PackageOpen, Plus, ScanSearch, Search, X } from "lucide-react";
import { DataLoadError, DataQueryRetryProvider } from "@/components/core/DataLoadError";
import { RouteLoader } from "@/components/core/RouteLoader";
import { toTarkovJsonGameMode, type TarkovJsonGameMode } from "@/lib/game-mode";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import { useSearchManifest } from "@/lib/search/useSearchManifest";
import { useUIStore } from "@/lib/stores/useUIStore";
import { useUserStore } from "@/lib/stores/useUserStore";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils/format-number";
import type { ItemSummary } from "@/types/items";
import { buildItemDemand } from "../demand/item-demand-model";
import { useDemandRequirements } from "../demand/useDemandRequirements";
import {
	buildInventoryRows,
	filterAndSortInventoryRows,
	inventoryDemandStacks,
	inventorySplits,
	type InventorySort,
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
	const [grid, setGrid] = useState(false);
	const [markers, setMarkers] = useState(true);
	const [needed, setNeeded] = useState(false);
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<InventorySort>("name");
	const [orderValues, setOrderValues] = useState<ReadonlyMap<string, number>>(() => new Map());
	const [orderCounts, setOrderCounts] = useState(itemCounts);

	const itemsById = useMemo(
		() => new Map<string, ItemSummary>((manifest.data?.items ?? []).map((item) => [item.id, item])),
		[manifest.data],
	);
	const rows = useMemo(() => buildInventoryRows(itemCounts, keptIds, itemsById), [itemCounts, keptIds, itemsById]);
	const visibleRows = useMemo(
		() => filterAndSortInventoryRows(rows, query, sort, orderCounts, orderValues),
		[rows, query, sort, orderCounts, orderValues],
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
	const splits = useMemo(
		() => (demand && !waitingForPrices ? inventorySplits(demand.rows) : null),
		[demand, waitingForPrices],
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
			<div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<h1 className="text-3xl font-bold tracking-tight text-foreground">INVENTORY</h1>
					{manifest.data && rows.length > 0 && (
						<p className="mt-1 text-sm text-muted-foreground">
							{formatNumber(rows.length)} item{rows.length !== 1 ? "s" : ""} · {formatNumber(totalCount)} total
						</p>
					)}
				</div>
				<div className="flex gap-2 self-start sm:self-auto">
					<ModeLink
						href="/uploader"
						className="inline-flex items-center gap-2 rounded border border-highlight/10 bg-shadow/40 px-3 py-2 text-sm font-semibold text-foreground hover:border-brand/50"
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
						className="inline-flex items-center gap-2 rounded bg-brand px-3 py-2 text-sm font-semibold text-inverse hover:bg-brand-hover"
					>
						<Plus size={16} />
						Add items
					</button>
				</div>
			</div>

			{manifest.data && (
				<div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
					<div className="flex rounded-md border border-highlight/10 p-0.5 text-xs">
						{[
							{ label: "Cards", isGrid: false },
							{ label: "Stash grid", isGrid: true },
						].map(({ label, isGrid }) => (
							<button
								type="button"
								key={label}
								aria-pressed={grid === isGrid}
								onClick={() => setGrid(isGrid)}
								className={cn(
									"rounded px-3 py-1.5 font-medium",
									grid === isGrid ? "bg-brand text-inverse" : "text-muted-foreground hover:text-foreground",
								)}
							>
								{label}
							</button>
						))}
					</div>
					{grid && (
						<>
							<label className="flex items-center gap-2">
								<input type="checkbox" checked={markers} onChange={(event) => setMarkers(event.target.checked)} />
								Show markers
							</label>
							<label className="flex items-center gap-2">
								<input type="checkbox" checked={needed} onChange={(event) => setNeeded(event.target.checked)} />
								Show missing checklist items
							</label>
						</>
					)}
				</div>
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
					<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
						<div className="flex h-10 flex-1 items-center gap-2 rounded-md border border-highlight/10 bg-shadow/40 px-3 focus-within:border-brand/50">
							<Search size={16} className="text-muted-foreground" aria-hidden="true" />
							<input
								type="text"
								aria-label="Filter inventory"
								placeholder="Filter inventory…"
								value={query}
								onChange={(event) => setQuery(event.target.value)}
								className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
							/>
							{query && (
								<button
									type="button"
									aria-label="Clear filter"
									onClick={() => setQuery("")}
									className="text-muted-foreground hover:text-foreground"
								>
									<X size={16} />
								</button>
							)}
						</div>
						<div
							role="radiogroup"
							aria-label="Sort inventory"
							className="flex rounded-md border border-highlight/10 p-0.5 text-xs"
						>
							{(
								[
									["name", "Name"],
									["total", "Count"],
									["value", "Unit value"],
								] as const
							).map(([value, label]) => (
								<button
									key={value}
									type="button"
									role="radio"
									aria-checked={sort === value}
									disabled={value === "value" && waitingForPrices}
									onClick={() => {
										setSort(value);
										setOrderCounts(itemCounts);
										if (value === "value")
											setOrderValues(new Map(priceIds.map((id) => [id, unitSellValue(prices.prices[id]) ?? 0])));
									}}
									className={cn(
										"rounded px-3 py-1.5 font-medium",
										sort === value ? "bg-brand text-inverse" : "text-muted-foreground hover:text-foreground",
									)}
								>
									{label}
								</button>
							))}
						</div>
					</div>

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
							mode={mode}
							rows={visibleRows}
							owned={rows}
							query={query}
							markers={markers}
							needed={needed}
							splits={splits}
							prices={prices}
							now={now}
							onOpen={openItemDetail}
						/>
					) : visibleRows.length === 0 ? (
						<p role="status" className="px-6 py-10 text-center text-sm text-muted-foreground">
							No inventory items match “{query}”.
						</p>
					) : (
						<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] items-start gap-3">
							{visibleRows.map(({ item, ...row }) => (
								<InventoryRow
									key={row.id}
									row={{ item, ...row }}
									onSetCount={(key, value) => setCount(row.id, key, value)}
									onOpenItem={item ? () => openItemDetail(item) : undefined}
									reasons={demand ? (demand.needs.get(row.id)?.reasons ?? []) : undefined}
									split={splits?.get(row.id)}
									surplus={decideSurplus(prices.prices[row.id], prices.states[row.id], now)}
								/>
							))}
						</ul>
					)}
				</>
			)}
		</main>
	);
}

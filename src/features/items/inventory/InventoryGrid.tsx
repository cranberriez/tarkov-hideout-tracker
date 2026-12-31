"use client";

import { useMemo, useState } from "react";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, Package } from "lucide-react";
import { itemChecklistPageQueryOptions } from "@/lib/query/page-data";
import { itemImageUrl } from "@/lib/utils/item-images";
import { iconCells } from "@/lib/utils/grid-image";
import { cn } from "@/lib/utils";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import type { ItemSummary } from "@/types/items";
import { decisionAppearance } from "../../uploader/DecisionMarker";
import { decideSurplus, type ItemAction } from "../../uploader/decision-model";
import { useChecklistItems } from "../useChecklistItems";
import { useItemPrices } from "../useItemPrices";
import type { PriceState } from "../deferred-prices";
import { missingChecklistRows, type InventoryRow, type InventorySplit } from "./inventory-model";

interface GridProps {
	mode: TarkovJsonGameMode;
	rows: InventoryRow[];
	owned: InventoryRow[];
	query: string;
	markers: boolean;
	needed: boolean;
	splits: Map<string, InventorySplit> | null;
	prices: PriceState;
	now: number;
	onOpen: (item: ItemSummary) => void;
}

const labels = { KEEP: "Keep", SELL: "Sell", HOLD: "Wait" };
const actions = Object.keys(labels) as ItemAction[];

export function InventoryGrid({ mode, rows, owned, query, markers, needed, splits, prices, now, onOpen }: GridProps) {
	const checklist = useQuery({ ...itemChecklistPageQueryOptions(mode), enabled: needed });
	const data = needed ? checklist.data : undefined;
	const hideCheap = useUserStore((state) => state.hideCheap);
	const checklistPrices = useItemPrices(mode, hideCheap ? (data?.itemIds ?? []) : [], "checklist");
	const itemById = useMemo(
		() =>
			Object.fromEntries(
				(data?.items ?? []).map((item) => [
					item.id,
					hideCheap ? { ...item, marketPrice: checklistPrices.prices[item.id] ?? null } : item,
				]),
			),
		[data, hideCheap, checklistPrices.prices],
	);
	const { sourceItems } = useChecklistItems({
		stations: data?.stations ?? [],
		questItemIndex: data?.questItemIndex ?? [],
		questAvailabilityQuests: data?.questAvailabilityQuests ?? [],
		questAnyOfGroups: data?.questAnyOfGroups ?? [],
		itemById,
		sort: { key: "alphabetic", direction: "asc" },
	});
	const missing = missingChecklistRows(owned, sourceItems, query);
	const tiles = [...rows, ...missing];

	return (
		<>
			{needed && checklist.isPending && <p role="status">Loading checklist…</p>}
			{needed && checklist.error && (
				<p role="alert" className="mb-2 text-warning">
					Checklist unavailable.{" "}
					<button type="button" onClick={() => void checklist.refetch()} className="underline">
						Retry checklist
					</button>
				</p>
			)}
			{!!data?.unresolvedItemIds.length && (
				<p role="alert" className="break-all text-warning">
					Missing checklist IDs: {data.unresolvedItemIds.join(", ")}
				</p>
			)}
			{needed && hideCheap && checklistPrices.state === "error" && (
				<p role="alert" className="text-warning">
					Some checklist prices are unavailable. Items without prices remain visible.{" "}
					<button type="button" onClick={() => void checklistPrices.refresh()}>
						Retry
					</button>
				</p>
			)}
			{!tiles.length && !(needed && (checklist.isPending || checklist.error)) && (
				<p role="status" className="py-6 text-center text-muted-foreground">
					No matching items
				</p>
			)}
			<Stash
				tiles={tiles}
				needed={needed}
				markers={markers}
				splits={splits}
				prices={prices}
				now={now}
				onOpen={onOpen}
			/>
		</>
	);
}

function Stash({
	tiles,
	needed,
	markers,
	splits,
	prices,
	now,
	onOpen,
}: Omit<GridProps, "mode" | "owned" | "rows" | "query"> & { tiles: InventoryRow[] }) {
	const [activeId, setActiveId] = useState<string | null>(null);
	const active = tiles.find((row) => row.id === activeId) ?? tiles[0];
	function advice(row: InventoryRow) {
		const split = splits?.get(row.id);
		if (!split || !markers) return [];
		const surplus = decideSurplus(prices.prices[row.id], prices.states[row.id], now);
		const entries: { action: ItemAction; fir: number; other: number; why?: string }[] = [];
		if (split.fir.keep || split.nonFir.keep)
			entries.push({ action: "KEEP", fir: split.fir.keep, other: split.nonFir.keep });
		if (split.fir.surplus || split.nonFir.surplus)
			entries.push({ action: surplus.action, fir: split.fir.surplus, other: split.nonFir.surplus, why: surplus.why });
		return entries;
	}
	return (
		active && (
			<div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
				<aside className="self-start rounded border border-border-color bg-secondary/20 p-4 text-xs lg:sticky lg:top-20 lg:col-start-2 lg:row-start-1">
					<div className="flex flex-wrap gap-3 text-muted-foreground">
						<span className="flex items-center gap-1 text-fir">
							<CircleCheck size={14} />
							FiR
						</span>
						<span className="flex items-center gap-1">
							<Package size={14} />
							Non-FiR
						</span>
					</div>
					{markers && (
						<div className="mt-3 flex gap-3">
							{actions.map((action) => {
								const { Icon, ink } = decisionAppearance[action];
								return (
									<span key={action} className={cn("inline-flex items-center gap-1", ink)}>
										<Icon size={14} />
										{labels[action]}
									</span>
								);
							})}
						</div>
					)}
					{needed && (
						<p className="mt-3 text-muted-foreground">
							Faded items follow your Items filters. Grouped alternatives are excluded.
						</p>
					)}
					<div className="mt-4 space-y-2 border-t border-border-color pt-3">
						<p className="break-words text-sm font-semibold">{active.item?.name ?? "Unknown item · " + active.id}</p>
						<p>
							FiR {active.fir} · Non-FiR {active.nonFir}
						</p>
						{active.checklist && (
							<p>
								Need {active.checklist.count} · {active.checklist.firCount} FiR
							</p>
						)}
						{advice(active).map(({ action, fir, other, why }) => (
							<div key={action}>
								<p className={decisionAppearance[action].ink}>
									{labels[action]} · {fir} FiR · {other} non-FiR
								</p>
								{why && <p className="mt-1 text-muted-foreground">{why}</p>}
							</div>
						))}
						<p className="text-muted-foreground">
							{active.item ? "Select an item to view details and edit counts." : "Use Cards to edit this missing ID."}
						</p>
					</div>
				</aside>
				<div className="min-w-0 overflow-x-auto">
					<div className="min-w-[640px] [container-type:inline-size]">
						<div
							className="grid grid-flow-row-dense grid-cols-10 auto-rows-[10cqw] border-l border-t border-border-color bg-shadow/50"
							style={{
								backgroundImage:
									"linear-gradient(to right,var(--color-border-color) 1px,transparent 1px),linear-gradient(to bottom,var(--color-border-color) 1px,transparent 1px)",
								backgroundSize: "10cqw 10cqw",
							}}
						>
							{tiles.map((row) => (
								<GridTile
									key={row.id}
									row={row}
									actions={advice(row).map((entry) => entry.action)}
									inspect={() => setActiveId(row.id)}
									onOpen={onOpen}
								/>
							))}
						</div>
					</div>
				</div>
			</div>
		)
	);
}

function GridTile({
	row,
	actions,
	inspect,
	onOpen,
}: {
	row: InventoryRow;
	actions: ItemAction[];
	inspect: () => void;
	onOpen: GridProps["onOpen"];
}) {
	const { item, fir, nonFir } = row;
	const [size, setSize] = useState({ columns: 1, rows: 1 });
	const [failed, setFailed] = useState(false);
	const name = item?.name ?? "Unknown item " + row.id;
	const description = [
		name,
		...(item?.shortName && item.shortName !== name ? [item.shortName] : []),
		fir + " FiR",
		nonFir + " non-FiR",
		...(row.checklist ? ["Need " + row.checklist.count] : []),
		...actions.map((a) => labels[a]),
	].join(" · ");
	return (
		<button
			type="button"
			aria-label={description}
			title={description}
			onMouseEnter={inspect}
			onFocus={inspect}
			onClick={() => item && onOpen(item)}
			aria-disabled={!item}
			style={{ gridColumn: "span " + size.columns, gridRow: "span " + size.rows }}
			className={cn(
				"relative min-h-0 min-w-0 overflow-hidden border-b border-r border-border-color bg-card text-[10px] group leading-tight hover:z-10 hover:ring-1 hover:ring-inset hover:ring-brand focus-visible:z-10 focus-visible:outline-brand",
			)}
		>
			{item && !failed ? (
				// Intrinsic grid pixels determine the item's footprint, so image resizing must be disabled.
				// eslint-disable-next-line @next/next/no-img-element
				<img
					src={itemImageUrl(item, "grid")}
					alt=""
					className={cn(
						"size-full object-contain",
						!fir && !nonFir && "opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100",
					)}
					onLoad={({ currentTarget }) => {
						const cells = iconCells({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight });
						if (cells.columns > 10 || cells.rows > 10) setFailed(true);
						else setSize(cells);
					}}
					onError={() => setFailed(true)}
				/>
			) : (
				<span className="block truncate px-1 text-muted-foreground">{item?.shortName || item?.name || "Unknown"}</span>
			)}
			<span className="absolute left-0 top-0 flex flex-col">
				{actions.map((action) => {
					const { Icon, ink } = decisionAppearance[action];
					return (
						<span key={action} className={cn("bg-card/95 p-0.5", ink)}>
							<Icon size={13} aria-hidden />
						</span>
					);
				})}
			</span>
			<span className="absolute inset-x-0 bottom-0 flex flex-wrap justify-evenly bg-card/90 font-mono tabular-nums">
				{row.checklist ? (
					<span>Need {row.checklist.count}</span>
				) : (
					<>
						<span className={cn("flex items-center gap-0.5", fir < 0 ? "text-danger" : "text-fir")}>
							<CircleCheck size={11} />
							{fir}
						</span>
						<span className={cn("flex items-center gap-0.5", nonFir < 0 && "text-danger")}>
							<Package size={11} />
							{nonFir}
						</span>
					</>
				)}
			</span>
		</button>
	);
}

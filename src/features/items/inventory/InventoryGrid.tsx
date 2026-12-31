"use client";

import { memo, useMemo, useState, useCallback, useRef, useEffect } from "react";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, Package, Trash2 } from "lucide-react";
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
import { missingChecklistRows, type InventoryRow, inventoryTiles, type InventoryTile } from "./inventory-model";

import type { ItemNeed } from "../demand/item-demand-model";
import type { InventoryOptions } from "./inventory-options";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { InventoryInspector } from "./InventoryInspector";
import { formatNumber } from "@/lib/utils/format-number";

interface GridProps {
	mode: TarkovJsonGameMode;
	tiles: InventoryTile[];
	owned: InventoryRow[];
	query: string;
	options: InventoryOptions;
	needs?: ReadonlyMap<string, ItemNeed>;
	prices: PriceState;
	onRemove?: (tile: InventoryTile) => void;
	onOpen: (item: ItemSummary) => void;
}

export function InventoryGrid({
	mode,
	tiles: ownedTiles,
	owned,
	query,
	options,
	needs,
	prices,
	onOpen,
	onRemove,
}: GridProps) {
	const { needed } = options;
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
	const tiles = [
		...ownedTiles,
		...missing.flatMap((row) => inventoryTiles(row, undefined, decideSurplus(undefined, undefined, 0), false, false)),
	];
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

			<Stash onRemove={onRemove} tiles={tiles} options={options} needs={needs} prices={prices} onOpen={onOpen} />
		</>
	);
}

function Stash({ tiles, options, needs, prices, onOpen, onRemove }: Omit<GridProps, "mode" | "owned" | "query">) {
	const [activeKey, setActiveKey] = useState<string | null>(null);
	const [mobileKey, setMobileKey] = useState<string | null>(null);
	const trigger = useRef<HTMLButtonElement | null>(null);
	useEffect(() => {
		const desktop = window.matchMedia("(min-width: 64rem)");
		const closePreview = () => setMobileKey(null);
		desktop.addEventListener("change", closePreview);
		return () => desktop.removeEventListener("change", closePreview);
	}, []);
	const select = useCallback(
		(tile: InventoryTile, button: HTMLButtonElement) => {
			if (onRemove) {
				onRemove(tile);
				return;
			}
			if (window.matchMedia("(min-width: 64rem)").matches) {
				if (tile.row.item) onOpen(tile.row.item);
			} else {
				trigger.current = button;
				setMobileKey(tile.key);
			}
		},
		[onOpen, onRemove],
	);
	const active = tiles.find((tile) => tile.key === activeKey) ?? tiles[0];
	const selected = mobileKey && tiles.find((tile) => tile.key === mobileKey);
	if (!active) return null;
	const { columns, markers } = options;
	const cell = 100 / columns + "cqw";
	// Give wider stashes more space, keeping the inspector between 16 and 24 rem.
	const panelWidth = { 8: 384, 10: 320, 12: 272 }[columns];
	const inspector = (tile: InventoryTile) => (
		<InventoryInspector key={tile.key} tile={tile} need={needs?.get(tile.row.id)} price={prices.prices[tile.row.id]} />
	);
	return (
		<div
			className="mx-auto grid gap-4 lg:grid-cols-[minmax(0,1fr)_clamp(16rem,calc(100%_-_var(--stash)),var(--inspector))]"
			style={
				{
					"--inspector": panelWidth + "px",
					"--stash": columns * 64 + 16 + "px",
					maxWidth: columns * 88 + panelWidth + 16,
				} as React.CSSProperties
			}
		>
			<div
				key={active.key}
				className="hidden lg:block lg:sticky lg:top-20 lg:self-start lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
			>
				{inspector(active)}
			</div>
			{selected && (
				<Dialog
					open
					onOpenChange={(open) => {
						if (!open) setMobileKey(null);
					}}
				>
					<DialogContent
						aria-describedby={undefined}
						className="top-auto bottom-0 w-full max-w-lg translate-y-0 rounded-b-none p-0"
						onCloseAutoFocus={(event) => {
							event.preventDefault();
							trigger.current?.focus({ preventScroll: true });
						}}
					>
						<DialogTitle className="sr-only">Inventory details</DialogTitle>
						<div className="max-h-[65dvh] overflow-y-auto overscroll-contain">{inspector(selected)}</div>
						{selected.row.item && (
							<div className="border-t border-border-color p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
								<button
									type="button"
									className="h-10 w-full rounded bg-brand text-sm font-semibold text-inverse hover:bg-brand-hover"
									onClick={() => {
										setMobileKey(null);
										if (selected.row.item) onOpen(selected.row.item);
									}}
								>
									Open item details
								</button>
							</div>
						)}
					</DialogContent>
				</Dialog>
			)}
			<div className="min-w-0 overflow-x-auto [--cell-min:64px] lg:[--cell-min:56px]">
				<div style={{ minWidth: "calc(" + columns + " * var(--cell-min))", containerType: "inline-size" }}>
					<div
						className="grid grid-flow-row-dense bg-shadow/50"
						style={{
							gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
							gridAutoRows: cell,
							backgroundImage:
								"linear-gradient(to right,var(--border-color) 1px,transparent 1px),linear-gradient(to bottom,var(--border-color) 1px,transparent 1px)",
							backgroundSize: cell + " " + cell,
						}}
					>
						{tiles.map((tile) => (
							<GridTile
								removing={!!onRemove}
								key={tile.key}
								tile={tile}
								columns={columns}
								markers={markers}
								inspect={setActiveKey}
								select={select}
							/>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

const GridTile = memo(function GridTile({
	removing,
	tile,
	columns,
	markers,
	inspect,
	select,
}: {
	removing: boolean;
	tile: InventoryTile;
	columns: number;
	markers: boolean;
	inspect: (key: string) => void;
	select: (tile: InventoryTile, button: HTMLButtonElement) => void;
}) {
	const { row, stacks, keep, surplus, decision } = tile;
	const { item } = row;
	const actions: ItemAction[] = [];
	if (markers && keep) actions.push("KEEP");
	if (markers && surplus) actions.push(decision.action);
	const [size, setSize] = useState({ columns: 1, rows: 1 });
	const [failed, setFailed] = useState(false);
	const name = item?.name ?? "Unknown item " + row.id;
	const description = [
		name,
		...(item?.shortName && item.shortName !== name ? [item.shortName] : []),
		...stacks.map((k) => row[k] + (k === "fir" ? " FiR" : " non-FiR")),
		...(row.checklist ? ["Need " + row.checklist.count] : []),
		...actions.map(
			(a) => (a === "HOLD" ? "Wait" : decisionAppearance[a].label) + " " + (a === "KEEP" ? keep : surplus),
		),
	].join(", ");
	return (
		<button
			type="button"
			data-inventory-stack={tile.key}
			disabled={removing && !stacks.some((k) => row[k] > 0)}
			aria-label={removing ? "Remove " + description : description}
			onPointerEnter={() => inspect(tile.key)}
			onFocus={() => inspect(tile.key)}
			onClick={(event) => select(tile, event.currentTarget)}
			style={{ gridColumn: "span " + Math.min(columns, size.columns), gridRow: "span " + size.rows }}
			className="group relative isolate min-h-0 min-w-0 overflow-hidden bg-card p-0 text-[10px] leading-tight focus-visible:outline-none enabled:cursor-pointer"
		>
			{item && !failed ? (
				// Intrinsic grid pixels determine the item's footprint, so image resizing must be disabled.
				// eslint-disable-next-line @next/next/no-img-element
				<img
					src={itemImageUrl(item, "grid")}
					alt=""
					draggable={false}
					className={cn(
						"pointer-events-none absolute inset-0 block size-full select-none object-fill group-hover:brightness-125 group-focus-visible:brightness-125",
						!stacks.length && "opacity-40 group-hover:opacity-100 group-focus-visible:opacity-100",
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

			<span className="pointer-events-none absolute inset-x-0.5 bottom-0.5 flex flex-wrap items-center justify-between font-mono text-[10px] font-semibold tabular-nums">
				{row.checklist ? (
					<span className="mx-auto rounded-sm bg-card/90 px-1 py-0.5">Need {formatNumber(row.checklist.count)}</span>
				) : (
					<>
						{actions.length > 0 && (
							<span className="flex items-center rounded-sm bg-card/90 p-0.5">
								{actions.map((action) => {
									const { Icon, ink } = decisionAppearance[action];
									return <Icon key={action} className={ink} size={11} aria-hidden />;
								})}
							</span>
						)}
						<span className="ml-auto flex flex-wrap justify-end gap-x-1 rounded-sm bg-card/90 p-0.5">
							{stacks.map((k) => {
								const Icon = k === "fir" ? CircleCheck : Package;
								return (
									<span
										key={k}
										className={cn(
											"flex items-center gap-0.5",
											k === "fir" ? "text-fir" : "text-foreground",
											row[k] < 0 && "text-danger",
										)}
									>
										<Icon size={10} aria-hidden />
										{formatNumber(row[k])}
									</span>
								);
							})}
							{!stacks.length && "0"}
						</span>
					</>
				)}
			</span>
			{/* Paint above the image and badges without changing the size of a grid track. */}
			<span
				aria-hidden="true"
				className={cn(
					"pointer-events-none absolute inset-0 grid place-items-center border border-border-color/70",
					removing
						? "group-enabled:group-hover:border-2 group-enabled:group-hover:border-danger group-enabled:group-hover:bg-danger/25 group-focus-visible:border-2 group-focus-visible:border-danger group-focus-visible:bg-danger/25"
						: "group-hover:border-2 group-hover:border-brand group-hover:bg-brand/10 group-focus-visible:border-2 group-focus-visible:border-brand group-focus-visible:bg-brand/10",
				)}
			>
				{removing && stacks.some((k) => row[k] > 0) && (
					<Trash2
						className="hidden rounded bg-card p-1 text-danger group-hover:block group-focus-visible:block"
						size={25}
					/>
				)}
			</span>
		</button>
	);
});

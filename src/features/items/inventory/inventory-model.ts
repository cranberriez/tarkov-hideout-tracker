import type { SurplusDecision } from "../../uploader/decision-model";
import type { ItemSummary } from "@/types/items";
import type { DemandStack, SaveReason, SummaryRow } from "../demand/item-demand-model";

export type InventoryCounts = Record<string, { have: number; haveFir: number }>;
export type InventorySort = "name" | "total" | "value";

export interface InventoryRow {
	id: string;
	/** Null when the saved ID is missing from the current release; the row stays editable. */
	item: ItemSummary | null;
	nonFir: number;
	fir: number;
	checklist?: { count: number; firCount: number; reasons: readonly SaveReason[] };
}

/**
 * Rows for every nonzero balance (including negative ones) plus `keptIds`, so rows
 * edited down to zero stay visible until the page is left.
 */
export function buildInventoryRows(
	counts: InventoryCounts,
	keptIds: ReadonlySet<string>,
	itemsById: ReadonlyMap<string, ItemSummary>,
): InventoryRow[] {
	const ids = new Set(keptIds);
	for (const [id, { have, haveFir }] of Object.entries(counts)) if (have !== 0 || haveFir !== 0) ids.add(id);
	return [...ids].map((id) => ({
		id,
		item: itemsById.get(id) ?? null,
		nonFir: counts[id]?.have ?? 0,
		fir: counts[id]?.haveFir ?? 0,
	}));
}

/**
 * `orderCounts` is a snapshot taken when the count sort was chosen, so editing a row
 * does not move it out from under the pointer. Rows absent from it use live counts.
 */
export function filterAndSortInventoryRows(
	rows: InventoryRow[],
	query: string,
	sort: InventorySort,
	orderCounts: InventoryCounts,
	orderValues: ReadonlyMap<string, number> = new Map(),
	ascending = sort === "name",
): InventoryRow[] {
	const needle = query.trim().toLowerCase();
	const filtered = needle
		? rows.filter(({ id, item }) =>
				[item?.name, item?.shortName, item ? undefined : id].some((text) => text?.toLowerCase().includes(needle)),
			)
		: rows;
	const total = (row: InventoryRow) => {
		const snapshot = orderCounts[row.id];
		return snapshot ? snapshot.have + snapshot.haveFir : row.fir + row.nonFir;
	};
	const direction = ascending ? 1 : -1;
	return [...filtered].sort((a, b) => {
		const byName = (a.item?.name ?? a.id).localeCompare(b.item?.name ?? b.id);
		if (sort === "value") {
			const left = orderValues.get(a.id),
				right = orderValues.get(b.id);
			if (!left || !right) return Number(!left) - Number(!right) || byName;
			return (left - right) * direction || byName;
		}
		if (sort === "total") return (total(a) - total(b)) * direction || byName;
		return Number(!a.item) - Number(!b.item) || byName * direction;
	});
}

/** Longer names fall back to the short name so the card stays one line. */
export const inventoryDisplayName = (item: ItemSummary) =>
	item.name.length > 24 && item.shortName ? item.shortName : item.name;

/**
 * Every known row as FIR and non-FIR demand stacks. Rows at or below zero still get a
 * zero stack so their hideout and quest uses resolve.
 */
export function inventoryDemandStacks(rows: readonly InventoryRow[]): DemandStack[] {
	return rows.flatMap(({ item, fir, nonFir }) =>
		item
			? [
					{ item, quantity: Math.max(0, fir), foundInRaid: "yes" as const },
					{ item, quantity: Math.max(0, nonFir), foundInRaid: "no" as const },
				]
			: [],
	);
}

export type InventorySplit = Record<"fir" | "nonFir", Record<"keep" | "surplus", number>>;

/** Keep the two counters separate so a surplus non-FiR copy never suggests selling a reserved FiR copy. */
export function inventorySplits(rows: readonly SummaryRow[]) {
	const splits = new Map<string, InventorySplit>();
	for (const { item, foundInRaid, category, quantity } of rows) {
		if (foundInRaid === "unknown") continue;
		const split = splits.get(item.id) ?? { fir: { keep: 0, surplus: 0 }, nonFir: { keep: 0, surplus: 0 } };
		split[foundInRaid === "yes" ? "fir" : "nonFir"][category] += quantity;
		splits.set(item.id, split);
	}
	return splits;
}

/** Longer lists show two uses and collapse the rest. */
export function previewReasons(reasons: readonly SaveReason[], expanded: boolean) {
	// Uses that apply now come first; the model order is kept otherwise.
	const ordered = [...reasons].sort((a, b) => Number(b.now) - Number(a.now));
	if (expanded || ordered.length <= 3) return { visible: ordered, hidden: 0 };
	return { visible: ordered.slice(0, 2), hidden: ordered.length - 2 };
}

/** Append individual checklist entries after owned stacks, leaving saved counts and demand untouched. */
export function missingChecklistRows(
	owned: readonly InventoryRow[],
	items: readonly { details: ItemSummary; count: number; firCount: number; reasons: readonly SaveReason[] }[],
	query: string,
): InventoryRow[] {
	const existing = new Set(owned.map((row) => row.id));
	const missing = items.flatMap(({ details: item, count, firCount, reasons }) =>
		existing.has(item.id) ? [] : [{ id: item.id, item, fir: 0, nonFir: 0, checklist: { count, firCount, reasons } }],
	);
	return filterAndSortInventoryRows(missing, query, "name", {});
}

export interface InventoryTile {
	key: string;
	row: InventoryRow;
	stacks: ("fir" | "nonFir")[];
	keep: number;
	surplus: number;
	split?: InventorySplit;
	decision: SurplusDecision;
}

/** A mixed stack must remain visible even if some copies are for sale. */
export function inventoryTiles(
	row: InventoryRow,
	split: InventorySplit | undefined,
	decision: SurplusDecision,
	separate: boolean,
	hideSell: boolean,
): InventoryTile[] {
	const keys = (["fir", "nonFir"] as const).filter((key) => row[key] !== 0);
	const groups = separate && keys.length > 1 ? keys.map((key) => [key]) : [keys];
	return groups.flatMap((stacks) => {
		const keep = stacks.reduce((n, k) => n + (split?.[k].keep ?? 0), 0);
		const surplus = stacks.reduce((n, k) => n + (split?.[k].surplus ?? 0), 0);
		if (
			hideSell &&
			!decision.pending &&
			decision.action === "SELL" &&
			!keep &&
			surplus > 0 &&
			stacks.every((k) => row[k] > 0)
		)
			return [];
		return [{ key: row.id + ":" + stacks.join("-"), row, stacks, keep, surplus, decision, split }];
	});
}

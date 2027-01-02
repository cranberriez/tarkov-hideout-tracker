import type { HigherLowerItem } from "../../types/contracts";
import type { ItemPresetPart } from "../../types/items";
import { standardItemImageUrl } from "../utils/item-images";

const PLACEHOLDER_IMAGE = "unknown-item";
/** Cheaper items crowd the bottom of the range with near-identical values. */
const MIN_ITEM_VALUE = 1000;

type Valued = { value: number; source: HigherLowerItem["source"] };

export interface ValueRow {
	id: string;
	name: string;
	image512pxLink: string | null;
	types: string[];
	presetParts: ItemPresetPart[] | null;
	defaultPresetId: string | null;
	/** Latest 7-day median with medium or high confidence. */
	flea: number | null;
	/** Cheapest rouble trader purchase price. */
	trader: number | null;
}

/** Shown and compared values: nearest 1,000 ₽, or nearest 100/10 for smaller values. */
function roundValue(value: number): number {
	const step = value >= 1000 ? 1000 : value >= 100 ? 100 : 10;
	return Math.round(value / step) * step;
}

function partCounts(parts: readonly ItemPresetPart[]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const part of parts) counts.set(part.itemId, (counts.get(part.itemId) ?? 0) + part.count);
	return counts;
}

/**
 * Values one mode's items. Items take a confident flea median, else their cheapest rouble trader price. A gun's
 * flea price is its default build's, so guns are valued only through the flea. Presets without their own price
 * are estimated from parts: a gun build starts from its default build and adds the parts it adds and subtracts
 * the default parts it removes; other presets sum their parts. Any part without a value leaves the preset out.
 */
function createValuer(rows: ReadonlyMap<string, ValueRow>) {
	const unit = (row: ValueRow | undefined): Valued | null =>
		!row
			? null
			: row.flea !== null
				? { value: row.flea, source: "flea" }
				: row.trader !== null
					? { value: row.trader, source: "trader" }
					: null;

	const sum = (counts: ReadonlyMap<string, number>): number | null => {
		let total = 0;
		for (const [itemId, count] of counts) {
			const value = unit(rows.get(itemId))?.value;
			if (value === undefined) return null;
			total += value * count;
		}
		return total;
	};

	const defaultBuild = (gun: ValueRow): number | null =>
		gun.flea ?? (gun.defaultPresetId ? (unit(rows.get(gun.defaultPresetId))?.value ?? null) : null);

	const estimate = (preset: ValueRow, parts: readonly ItemPresetPart[]): number | null => {
		const gun = parts.map((part) => rows.get(part.itemId)).find((row) => row?.types.includes("gun"));
		const defaultParts = gun?.defaultPresetId ? rows.get(gun.defaultPresetId)?.presetParts : null;
		if (!gun || !defaultParts || gun.defaultPresetId === preset.id) return sum(partCounts(parts));
		const base = defaultBuild(gun);
		if (base === null) return null;
		const counts = partCounts(parts);
		const defaults = partCounts(defaultParts);
		const added = new Map<string, number>();
		const removed = new Map<string, number>();
		for (const id of new Set([...counts.keys(), ...defaults.keys()])) {
			const difference = (counts.get(id) ?? 0) - (defaults.get(id) ?? 0);
			if (difference > 0) added.set(id, difference);
			else if (difference < 0) removed.set(id, -difference);
		}
		const plus = sum(added);
		const minus = sum(removed);
		return plus === null || minus === null ? null : base + plus - minus;
	};

	return (row: ValueRow): Valued | null => {
		if (row.types.includes("gun")) return row.flea !== null ? { value: row.flea, source: "flea" } : null;
		const own = unit(row);
		if (own || !row.types.includes("preset") || !row.presetParts) return own;
		const value = estimate(row, row.presetParts);
		return value === null ? null : { value, source: "parts" };
	};
}

export function playableItems(rows: ReadonlyMap<string, ValueRow>): HigherLowerItem[] {
	const valueOf = createValuer(rows);

	const playableDefaults = new Set<string>();
	const items: HigherLowerItem[] = [];
	for (const row of rows.values()) {
		const valued = valueOf(row);
		if (!valued || valued.value < MIN_ITEM_VALUE) continue;
		const preset = row.defaultPresetId ? rows.get(row.defaultPresetId) : undefined;
		const image = row.defaultPresetId
			? (preset?.image512pxLink ?? standardItemImageUrl(row.defaultPresetId, "512"))
			: row.image512pxLink;
		if (image?.includes(PLACEHOLDER_IMAGE)) continue;
		if (row.defaultPresetId) playableDefaults.add(row.defaultPresetId);
		items.push({
			id: row.id,
			name: row.name,
			value: roundValue(valued.value),
			source: valued.source,
			...(image && image !== standardItemImageUrl(row.id, "512") ? { image512pxLink: image } : {}),
		});
	}
	return items.filter((item) => !playableDefaults.has(item.id));
}

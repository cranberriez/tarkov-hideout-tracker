import type { InventorySort } from "./inventory-model";

export const INVENTORY_OPTIONS_KEY = "tarkov-inventory-settings-v1";
export const GRID_COLUMNS = [8, 10, 12] as const;

export interface InventoryOptions {
	grid: boolean;
	markers: boolean;
	needed: boolean;
	hideSell: boolean;
	separate: boolean;
	columns: (typeof GRID_COLUMNS)[number];
	sort: InventorySort;
	ascending: boolean;
}

function readOptions(raw: string | null): Record<string, unknown> {
	try {
		const value: unknown = JSON.parse(raw ?? "null");
		if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
	} catch {
		// A malformed preference must not block access to saved inventory.
	}
	return {};
}

export function parseInventoryOptions(raw: string | null): InventoryOptions {
	const saved = readOptions(raw);
	const sort = saved.sort === "value" || saved.sort === "total" ? saved.sort : "name";
	return {
		grid: saved.grid === true,
		markers: saved.markers !== false,
		needed: saved.needed === true,
		hideSell: saved.hideSell === true,
		separate: saved.separate !== false,
		columns: GRID_COLUMNS.find((width) => width === saved.columns) ?? 10,
		sort,
		ascending: typeof saved.ascending === "boolean" ? saved.ascending : sort === "name",
	};
}

export function updateInventoryOptions(raw: string | null, patch: Partial<InventoryOptions>) {
	return JSON.stringify({ ...readOptions(raw), ...patch });
}

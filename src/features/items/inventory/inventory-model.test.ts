import assert from "node:assert/strict";
import test from "node:test";
import { iconCells } from "../../../lib/utils/grid-image";
import {
	filterAndSortInventoryRows,
	missingChecklistRows,
	inventoryDemandStacks,
	inventorySplits,
	inventoryTiles,
} from "./inventory-model";

const item = { id: "bolt", name: "Bolt", normalizedName: "bolt" };

test("inventory combines Kappa and other reservations without mixing FiR and non-FiR surplus", () => {
	const splits = inventorySplits([
		{ item, foundInRaid: "yes", quantity: 1, category: "keep", kappa: true },
		{ item, foundInRaid: "yes", quantity: 2, category: "keep" },
		{ item, foundInRaid: "yes", quantity: 3, category: "surplus" },
		{ item, foundInRaid: "no", quantity: 4, category: "surplus" },
	]);
	assert.deepEqual(splits.get(item.id), {
		fir: { keep: 3, surplus: 3 },
		nonFir: { keep: 0, surplus: 4 },
	});
});

test("missing items and negative balances cannot supply copies for sale", () => {
	const stacks = inventoryDemandStacks([
		{ id: "unknown", item: null, fir: 5, nonFir: 1 },
		{ id: item.id, item, fir: -1, nonFir: 2 },
	]);
	assert.deepEqual(stacks, [
		{ item, foundInRaid: "yes", quantity: 0 },
		{ item, foundInRaid: "no", quantity: 2 },
	]);
});

test("grid cell spans match one-cell, Salewa and tank battery artwork", () => {
	assert.deepEqual(iconCells({ width: 64, height: 64 }), { columns: 1, rows: 1 });
	assert.deepEqual(iconCells({ width: 64, height: 127 }), { columns: 1, rows: 2 });
	assert.deepEqual(iconCells({ width: 253, height: 127 }), { columns: 4, rows: 2 });
});

test("missing tiles exclude existing rows, stay searchable and add no inventory", () => {
	const owned = [{ id: item.id, item, fir: 2, nonFir: 0 }];
	const extra = { ...item, id: "nut", name: "Screw nut" };
	const reasons = [{ kind: "quest" as const, id: "q", label: "Quest", count: 4, firCount: 1, now: true }];
	const items = [
		{ details: item, count: 1, firCount: 0, reasons: [] },
		{ details: extra, count: 4, firCount: 1, reasons },
	];
	assert.deepEqual(missingChecklistRows(owned, items, "nut"), [
		{ id: "nut", item: extra, fir: 0, nonFir: 0, checklist: { count: 4, firCount: 1, reasons } },
	]);
	assert.deepEqual(missingChecklistRows(owned, items, "Bolt"), []);
	assert.equal(owned.length, 1);
});

test("unit value sort uses the selected snapshot regardless of current counts", () => {
	const rows = [
		{ id: item.id, item, fir: 500, nonFir: 0 },
		{ id: "nut", item: { ...item, id: "nut", name: "Nut" }, fir: 1, nonFir: 0 },
	];
	assert.deepEqual(
		filterAndSortInventoryRows(
			rows,
			"",
			"value",
			{},
			new Map([
				["bolt", 3],
				["nut", 9],
			]),
		).map((row) => row.id),
		["nut", "bolt"],
	);
});

test("split stacks keep their own counts and only sell-only stacks disappear", () => {
	const row = { id: item.id, item, fir: 9, nonFir: 2 };
	const split = { fir: { keep: 3, surplus: 6 }, nonFir: { keep: 0, surplus: 2 } };
	const sell = { action: "SELL" as const, why: "Normal price" };
	const tiles = inventoryTiles(row, split, sell, true, true);
	assert.deepEqual(
		tiles.map((t) => [t.stacks, t.keep, t.surplus]),
		[[["fir"], 3, 6]],
	);
	const combined = inventoryTiles(row, split, sell, false, true);
	assert.deepEqual(
		combined.map((t) => [t.stacks, t.keep, t.surplus]),
		[[["fir", "nonFir"], 3, 8]],
	);
	assert.equal(inventoryTiles(row, split, { ...sell, action: "HOLD" }, true, true).length, 2);
	assert.equal(inventoryTiles(row, undefined, sell, true, true).length, 2);
	assert.equal(inventoryTiles(row, split, { ...sell, pending: true }, true, true).length, 2);
});

test("reversing sort keeps unpriced items at the end", () => {
	const rows = [
		{ id: item.id, item, fir: 2, nonFir: 0 },
		{ id: "x", item: null, fir: 0, nonFir: 1 },
		{ id: "nut", item: { ...item, id: "nut", name: "Nut" }, fir: 5, nonFir: 0 },
	];
	const values = new Map([
		["bolt", 10],
		["nut", 5],
	]);
	assert.deepEqual(
		filterAndSortInventoryRows(rows, "", "value", {}, values, true).map((r) => r.id),
		["nut", "bolt", "x"],
	);
	assert.deepEqual(
		filterAndSortInventoryRows(rows, "", "name", {}, values, false).map((r) => r.id),
		["nut", "bolt", "x"],
	);
	assert.deepEqual(
		filterAndSortInventoryRows(rows, "", "total", {}, values, true).map((r) => r.id),
		["x", "bolt", "nut"],
	);
});

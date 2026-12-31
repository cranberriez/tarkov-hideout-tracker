import assert from "node:assert/strict";
import test from "node:test";
import { parseInventoryOptions, updateInventoryOptions, type InventoryOptions } from "./inventory-options";

test("inventory preferences survive a refresh and changing views preserves grid settings", () => {
	const settings: InventoryOptions = {
		grid: true,
		columns: 12,
		needed: true,
		hideSell: true,
		separate: false,
		markers: false,
		sort: "value",
		ascending: true,
	};
	const raw = updateInventoryOptions(null, settings);
	assert.deepEqual(parseInventoryOptions(raw), settings);
	const list = updateInventoryOptions(raw, { grid: false });
	assert.deepEqual(parseInventoryOptions(list), { ...settings, grid: false });
});

test("invalid inventory preferences fall back independently", () => {
	const defaults = parseInventoryOptions(null);
	for (const raw of ["{", "[]", "false", '{"grid":"false","sort":"bad","columns":99}']) {
		assert.deepEqual(parseInventoryOptions(raw), defaults);
	}
	assert.deepEqual(parseInventoryOptions('{"sort":"total","ascending":"yes","columns":8}'), {
		...defaults,
		columns: 8,
		sort: "total",
		ascending: false,
	});
});

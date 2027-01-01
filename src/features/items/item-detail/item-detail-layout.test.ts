import assert from "node:assert/strict";
import test from "node:test";
import { itemDetailLayout } from "./item-detail-layout";

const empty = { hideout: 0, quests: 0, traders: 0, crafting: 0 };
const ok = { hideout: null, quests: null, traders: null, crafting: null };

test("an inventory or sale-only item stays compact until a chart is requested", () => {
	for (const charts of [false, true]) {
		const view = itemDetailLayout(empty, ok, null, charts);
		assert.equal(view.layout, "compact");
		assert.deepEqual(view.uses, []);
		assert.equal(view.activeTab, null);
	}
	assert.equal(itemDetailLayout(empty, ok, "prices", true).layout, "full");
	assert.equal(itemDetailLayout(empty, ok, "prices", false).layout, "compact");
});

test("a lone use opens directly and a stale selection cannot hide it", () => {
	for (const use of ["quests", "hideout", "traders", "crafting"]) {
		const view = itemDetailLayout({ ...empty, [use]: 1 }, ok, "hideout", false);
		assert.equal(view.layout, "single");
		assert.equal(view.activeTab, use);
	}
});

test("multiple uses respect selection and keep retryable sections available", () => {
	const counts = { ...empty, quests: 2, crafting: 5 };
	const view = itemDetailLayout(counts, { ...ok, traders: "Request failed" }, "crafting", false);
	assert.equal(view.layout, "full");
	assert.deepEqual(view.uses, ["quests", "traders", "crafting"]);
	assert.equal(view.activeTab, "crafting");
	assert.equal(itemDetailLayout(empty, { ...ok, quests: "Missing data" }, null, false).activeTab, "quests");
});

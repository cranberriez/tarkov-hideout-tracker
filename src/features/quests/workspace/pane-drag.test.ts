import assert from "node:assert/strict";
import test from "node:test";
import { paneDrag, snapReady, SNAP_DELAY_MS } from "./pane-drag";

test("split clamps and requires strictly more than half of each remaining gap", () => {
	// 1500px workspace: divider runs from 600 to 1000, midpoint thresholds 300 and 1250.
	const drag = (dx: number) => paneDrag("split", 0.5, 1500, 600, dx);
	assert.deepEqual(drag(100), { target: null, next: 0.25 });
	assert.deepEqual(drag(-500), { target: null, next: 1 });
	assert.deepEqual(drag(450), { target: null, next: 0 });
	assert.equal(drag(-501).target, "full");
	assert.equal(drag(451).target, "hidden");
});
test("edge drags restore the previous split only beyond the midpoint", () => {
	assert.equal(paneDrag("full", 0.4, 1500, 600, 300).target, null);
	assert.deepEqual(paneDrag("full", 0.4, 1500, 600, 301), { target: "split", next: 0.4 });
	assert.equal(paneDrag("hidden", 0.6, 1500, 600, -250).target, null);
	assert.deepEqual(paneDrag("hidden", 0.6, 1500, 600, -251), { target: "split", next: 0.6 });
});
test("snap requires an uninterrupted hold on the same target before release", () => {
	const pending = { target: "full" as const, since: 100 };
	assert.equal(snapReady("full", pending, 100 + SNAP_DELAY_MS - 1), false);
	assert.equal(snapReady("full", pending, 100 + SNAP_DELAY_MS), true);
	assert.equal(snapReady("hidden", pending, 1000), false);
	assert.equal(snapReady(null, pending, 1000), false);
	assert.equal(snapReady("full", null, 1000), false);
});

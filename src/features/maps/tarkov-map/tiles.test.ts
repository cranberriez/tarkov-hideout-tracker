import assert from "node:assert/strict";
import test from "node:test";
import { resolveMap } from "./catalog";
import { floorAt, floorsOf } from "./floors";
import { tileRange, tileSets } from "./tiles";

test("Icebreaker uses distinct deck art and never requests phantom edge tiles", () => {
	const map = resolveMap("icebreaker")!;
	assert.equal(tileSets(map).length, 13);
	assert.equal(floorsOf(map).length, 13);
	assert.equal(floorAt(map, { x: 0, y: 19, z: 0 }).tilePath, "icebreaker/0_infirmary/{z}/{x}/{y}.png");
	for (let zoom = 0; zoom <= map.maxZoom!; zoom++) {
		const range = tileRange(map, zoom)!;
		assert.equal(range.x0, 0);
		assert.equal(range.y0, 0);
		assert.equal(range.y1, 2 ** zoom - 1);
	}
});

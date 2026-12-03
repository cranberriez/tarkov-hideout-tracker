import assert from "node:assert/strict";
import test from "node:test";
import { tagDrivenRevalidateSeconds } from "./cache-tags";

test("long lifetimes need REVALIDATE_SECRET, otherwise the old short lifetime applies", () => {
	assert.equal(tagDrivenRevalidateSeconds(undefined, {}), 300);
	assert.equal(tagDrivenRevalidateSeconds(undefined, { REVALIDATE_SECRET: "  " }), 300);
	assert.equal(tagDrivenRevalidateSeconds(7200, {}), 7200);
	assert.equal(tagDrivenRevalidateSeconds(undefined, { REVALIDATE_SECRET: "s" }), 24 * 60 * 60);
	assert.equal(tagDrivenRevalidateSeconds(7200, { REVALIDATE_SECRET: "s" }), 24 * 60 * 60);
});

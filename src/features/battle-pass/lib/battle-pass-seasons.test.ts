import assert from "node:assert/strict";
import test from "node:test";
import { getBattlePassData } from "../../../lib/battle-pass-seasons";
import { profileDocumentCounts } from "./battle-pass-inventory";
import { planGoals, unlockedPages, coverCosts } from "./battle-pass-model";
import { battlePassPageHref, resolvePassSeason } from "./battle-pass-page-link";
test("season registries retain Season 1 IDs/key and independently own placeholder metadata", () => {
	const one = getBattlePassData("season-1"),
		two = getBattlePassData("season-2");
	assert.equal(one.storageKey, "tarkov-battle-pass-season-1-v1");
	assert.equal(two.storageKey, "tarkov-battle-pass-season-2-v1");
	assert.ok(two.placeholder);
	assert.ok(two.notice);
	assert.equal(one.placeholder, false);
	assert.ok(one.tiles.every((tile) => tile.id.startsWith("season-1-")));
	assert.equal("documentItemIds" in two, false);
	assert.equal("pages" in two, false);
});
test("pass links override the remembered pass and invalid preferences fall back to the live pass", () => {
	assert.equal(resolvePassSeason("season-2", "season-1", "season-1"), "season-2");
	assert.equal(resolvePassSeason(undefined, "season-1", "season-2"), "season-1");
	assert.equal(resolvePassSeason(undefined, "unknown", "season-2"), "season-2");
	assert.equal(resolvePassSeason(undefined, null, "season-2"), "season-2");
});
test("planning and completion cannot recognize another season's reward IDs", () => {
	const one = getBattlePassData("season-1");
	const fresh = "season-2-test";
	const old = one.tiles[0].id;
	const plan = planGoals([fresh, old], [fresh], one.pages);
	assert.deepEqual(plan.unresolvedIds, [fresh]);
	assert.ok(plan.selected.some((tile) => tile.id === old));
	assert.equal(unlockedPages([fresh], one.pages)[1], false);
});
test("selected document mapping controls inventory totals", () => {
	const mapping = { financial: "test-financial" };
	const counts = { "test-financial": { have: 20, haveFir: 5 } };
	assert.equal(profileDocumentCounts(counts, mapping).financial, 25);
	assert.equal(coverCosts({ different: 5 }, {}, 0, false, [], ["different"]).missing, 5);
});
test("page links carry the season and page anchor", () => {
	assert.equal(battlePassPageHref(2, "season-2"), "/battle-pass?page=2&season=season-2#pass-page-2");
});

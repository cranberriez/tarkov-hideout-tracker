import assert from "node:assert/strict";
import test from "node:test";
import { FIRST_SEASON_ID, SEASONS, getSeason, getScheduledSeason } from "./seasons";
import { getSeasonalCraftingSettings } from "./seasonal";

test("Season 1 closes on schedule and Season 2 stays unavailable without a confirmed start", () => {
	const first = getSeason(FIRST_SEASON_ID);
	assert.ok(first.endsAt !== null);
	assert.equal(new Date(first.endsAt).toISOString(), "2026-12-07T09:00:00.000Z");
	assert.equal(getScheduledSeason(first.endsAt - 1)?.id, "season-1");
	assert.equal(getScheduledSeason(first.endsAt), null);
	if (SEASONS[1].startsAt === null) assert.equal(getScheduledSeason(Date.UTC(2026, 11, 31)), null);
	assert.equal(getSeason("season-2").endsAt, null);
	assert.equal(getSeasonalCraftingSettings("KORD", 17, "season-1").craftingSkillLevel, 51);
	assert.equal(getSeasonalCraftingSettings("KORD", 17, "season-2").craftingSkillLevel, 17);
	assert.equal(getSeasonalCraftingSettings("PVE", 17, "season-1").craftingSkillLevel, 17);
});

test("a gap between seasons has no scheduled season (fixture with a set Season 2 start)", () => {
	const firstEnd = SEASONS[0].endsAt;
	const secondStart = Date.UTC(2026, 11, 28);
	const fixture = [SEASONS[0], { ...SEASONS[1], startsAt: secondStart }] as const;
	assert.equal(getScheduledSeason(firstEnd - 1, fixture)?.id, "season-1");
	assert.equal(getScheduledSeason(firstEnd, fixture), null);
	assert.equal(getScheduledSeason(secondStart - 1, fixture), null);
	assert.equal(getScheduledSeason(secondStart, fixture)?.id, "season-2");
});

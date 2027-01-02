import assert from "node:assert/strict";
import test from "node:test";
import type { FullQuest } from "@/types/quests";
import { toQuestSummary } from "../../../lib/quests/quest-summary";
import { buildRaidPlan, raidDestination, orderedSections, raidColumns, raidSummary } from "./raid-plan";

function fixture(id: string, objectives: unknown[]) {
	return toQuestSummary({ id, name: id, objectives } as FullQuest);
}
const map = (normalizedName: string) => ({ normalizedName });
test("raid previews shorten simple kills only when the map and all conditions are clear", () => {
	const plain = "Eliminate Scavs on Interchange, Ground Zero, Woods, or Customs";
	const restricted = [
		"Eliminate Scavs on Woods with an AKS-74U",
		"Eliminate Scavs from over 40 meters away",
		"Eliminate Scavs on Woods and Customs",
		"Eliminate Scavs on Woods, or near the dorms",
		"Eliminate Scavs on Factory",
	];
	const quest = fixture(
		"kills",
		[plain, ...restricted, "Kill PMC operatives on Woods"].map((description, i) => ({
			id: String(i),
			type: "shoot",
			description,
			count: 20,
			maps: [map("woods")],
		})),
	);
	const sections = buildRaidPlan([quest], {}, new Set(["kills"]), true).buckets.get("woods")!.sections;
	const scavs = sections.get("Scavs")!;
	assert.deepEqual(raidSummary(scavs, "Woods"), ["20 × Scav kills", ...restricted.map((text) => "20 × " + text)]);
	assert.deepEqual(raidSummary(sections.get("PMCs")!, "Woods"), ["20 × PMC kills"]);
	assert.equal(scavs.tasks[0].description, plain);
});

test("bosses follow their own maps and variants count only once", () => {
	const q = fixture("hunt", [
		{ id: "k", type: "shoot", description: "Kill Killa", maps: [map("interchange")] },
		{ id: "t", type: "shoot", description: "Kill Tagilla", maps: [map("factory"), map("factory-night")] },
		{ id: "m", type: "mark", description: "Mark tanks", count: 3 },
		{ id: "h", type: "pickupQuestItem", description: "Hand over the package" },
	]);
	const { buckets } = buildRaidPlan([q], {}, new Set(["hunt"]), true);
	assert.deepEqual(raidSummary(buckets.get("factory")!.sections.get("Bosses & guards")!), ["Kill Tagilla"]);
	assert.equal(buckets.get("factory")!.sections.get("Bosses & guards")!.tasks.length, 1);
	assert.deepEqual(raidSummary(buckets.get("interchange")!.sections.get("Bosses & guards")!), ["Kill Killa"]);
	assert.deepEqual(raidSummary(buckets.get("any")!.sections.get("Mark")!), ["3 \u00d7 Mark tanks"]);
	assert.equal(buckets.get("any")!.sections.has("Quest items"), false);
});
test("the active plan omits checked and optional objectives", () => {
	const q = fixture("task", [
		{ id: "v", type: "visit", description: "Visit camp" },
		{ id: "e", type: "extract", description: "Extract", optional: true },
	]);
	const checked = { task: { v: true } };
	assert.equal(buildRaidPlan([q], checked, new Set(["task"]), true).buckets.size, 0);
	assert.equal(buildRaidPlan([q], checked, new Set(), false).buckets.get("any")!.sections.size, 2);
});
test("generic inventory requirements stay out of raid destinations in both scopes", () => {
	const item = { description: "Find kit", type: "findItem", itemIds: ["kit"], count: 2, foundInRaid: true };
	const first = fixture("first", [
		{ ...item, id: "f" },
		{ ...item, id: "g", type: "giveItem" },
	]);
	const second = fixture("second", [{ ...item, id: "f", count: 1, foundInRaid: false }]);
	const other = fixture("other", [{ ...item, id: "f" }]);
	const active = new Set(["first", "second"]);
	for (const activeOnly of [true, false]) {
		const plan = buildRaidPlan([first, second, other], {}, active, activeOnly);
		assert.equal(plan.buckets.size, 0);
	}
});

test("combat targets stay together and quest pickups are separate from loot", () => {
	const q = fixture("mix", [
		{ id: "a", type: "findItem", description: "Find equipment" },
		{ id: "b", type: "shoot", description: "Eliminate any target with a Scav vest" },
		{ id: "c", type: "findQuestItem", description: "Get package" },
		{ id: "d", type: "shoot", description: "Eliminate BEAR PMC operatives" },
		{ id: "e", type: "shoot", description: "Eliminate Sniper Scavs" },
		{ id: "f", type: "shoot", description: "Eliminate Scavs on Woods" },
	]);
	const bucket = buildRaidPlan([q], {}, new Set(["mix"]), true).buckets.get("any");
	assert.deepEqual(
		orderedSections(bucket).map((s) => s.label),
		["Scavs", "PMCs", "Other combat", "Quest items", "Regular items"],
	);
	assert.equal(bucket?.sections.get("Scavs")?.tasks.length, 2);
	const columns = raidColumns(bucket!);
	assert.deepEqual(
		columns.map((column) => column.tasks.length),
		[2, 1, 0, 1, 2, 0, 0, 0],
	);
	assert.deepEqual(columns.flatMap((column) => column.tasks.map((task) => task.id)).sort(), [
		"a",
		"b",
		"c",
		"d",
		"e",
		"f",
	]);
});

test("shared objectives merge without inflating map or kill quest totals", () => {
	const q = fixture("hunt", [
		{ id: "one", type: "shoot", description: "Kill Scavs", maps: [map("woods")] },
		{ id: "two", type: "shoot", description: "Kill PMCs" },
		{ id: "three", type: "giveItem", description: "Hand over supplies" },
	]);
	const { buckets } = buildRaidPlan([q], {}, new Set(["hunt"]), true);
	const woods = raidDestination(buckets, "woods");
	assert.equal(woods.questIds.size, 1);
	assert.equal(woods.counts.get("Kill")?.size, 1);
	assert.equal(woods.sections.get("PMCs")?.tasks[0].anyMap, true);
	assert.equal(woods.sections.has("Hand over"), false);
	assert.equal(raidDestination(buckets, "customs").questIds.size, 1);
});

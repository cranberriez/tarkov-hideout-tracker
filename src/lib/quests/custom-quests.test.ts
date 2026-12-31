import assert from "node:assert/strict";
import test from "node:test";
import type { FullQuest } from "@/types/quests";
import pveTasks from "../data/tasks-pve.json";
import pvpSeasonTasks from "../data/tasks-pvp-season.json";
import regularTasks from "../data/tasks-regular.json";
import { prepareQuestDataForMode } from "./quest-preparation";
import { toQuestSummary } from "./quest-summary";
import {
	applyCustomQuests,
	CUSTOM_QUEST_MANIFEST,
	validateCustomQuestManifest,
	type CustomQuestManifest,
} from "./custom-quests";

const mechanic = { id: "5a7c2eca46aef81a7ca2145d", name: "Mechanic", normalizedName: "mechanic" };

function quest(id: string, name: string, overrides: Partial<FullQuest> = {}): FullQuest {
	return {
		id,
		name,
		normalizedName: name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/(^-|-$)/g, ""),
		experience: 0,
		trader: mechanic,
		taskRequirements: [],
		traderRequirements: [],
		otherRequirements: [],
		objectives: [],
		...overrides,
	};
}

test("shipped custom quests reference only known quests, traders and maps", () => {
	const known = new Set<string>();
	for (const tasks of [pveTasks, pvpSeasonTasks, regularTasks]) {
		for (const id of Object.keys(tasks.data.tasks)) known.add(id);
	}
	assert.deepEqual(validateCustomQuestManifest(CUSTOM_QUEST_MANIFEST, known), []);
});

test("adds new custom quests with resolved prerequisites and a source marker", () => {
	const manifest: CustomQuestManifest = {
		version: 1,
		quests: [
			{ id: "custom-a", name: "Alpha", trader: "mechanic", source: "wiki", anchor: "p1" },
			{ id: "custom-b", name: "Beta", trader: "mechanic", source: "wiki", anchor: "p1", requires: ["custom-a"] },
		],
	};
	const result = applyCustomQuests([quest("p1", "Provider")], "regular", manifest);
	const beta = result.find((entry) => entry.id === "custom-b");
	assert.equal(result.length, 3);
	assert.deepEqual(beta?.taskRequirements, [{ task: { id: "custom-a", name: "Alpha" }, status: ["complete"] }]);
	assert.equal(beta?.customSource, "wiki");
});

test("patches only the fields a custom entry defines on a provider quest", () => {
	const manifest: CustomQuestManifest = {
		version: 1,
		quests: [{ id: "p1", name: "Renamed", source: "wiki", experience: 5 }],
	};
	const [patched] = applyCustomQuests([quest("p1", "Provider", { minPlayerLevel: 12 })], "regular", manifest);
	assert.equal(patched.name, "Renamed");
	assert.equal(patched.minPlayerLevel, 12);
	assert.equal(patched.experience, 5);
});

test("does not add anchored quests when the anchor is absent", () => {
	const manifest: CustomQuestManifest = {
		version: 1,
		quests: [{ id: "custom-a", name: "Alpha", trader: "mechanic", source: "wiki", anchor: "p1" }],
	};
	const provider = [quest("other", "Other")];
	assert.deepEqual(applyCustomQuests(provider, "regular", manifest), provider);
});

test("provider wins once it ships a quest with the same name", () => {
	const manifest: CustomQuestManifest = {
		version: 1,
		quests: [{ id: "custom-a", name: "Alpha", trader: "mechanic", source: "wiki", anchor: "p1" }],
	};
	const provider = [quest("p1", "Provider"), quest("real-a", "Alpha")];
	assert.deepEqual(applyCustomQuests(provider, "regular", manifest), provider);
});

test("skips entries with an unresolved prerequisite and respects mode scope", () => {
	const warn = console.warn;
	console.warn = () => {};
	try {
		const manifest: CustomQuestManifest = {
			version: 1,
			quests: [
				{ id: "custom-a", name: "Alpha", trader: "mechanic", source: "wiki", anchor: "p1", requires: ["missing"] },
				{ id: "custom-b", name: "Beta", trader: "mechanic", source: "wiki", anchor: "p1", modes: ["pve"] },
			],
		};
		const provider = [quest("p1", "Provider")];
		assert.equal(applyCustomQuests(provider, "regular", manifest).length, 1);
		assert.equal(applyCustomQuests(provider, "pve", manifest).length, 2);
	} finally {
		console.warn = warn;
	}
});

test("Trails uses three single-map markers until the provider supplies the quest", () => {
	const id = "6afff81825e7cd0e1237ebbb";
	const anchor = quest("5d24b81486f77439c92d6ba8", "Acquaintance");
	const trails = applyCustomQuests([anchor], "regular").find((q) => q.id === id)!;
	assert.equal(trails.trader.name, "Jaeger");
	assert.deepEqual(
		trails.objectives.map((o) => o.locations?.[0]?.map.normalizedName),
		["lighthouse", "woods", "customs"],
	);
	assert.ok(trails.objectives.every((o) => o.locations?.[0]?.position));
	const real = quest(id, "Provider title");
	assert.deepEqual(
		applyCustomQuests([anchor, real], "regular").filter((q) => q.id === id),
		[real],
	);
});

test("The Mark consumes one knife at each placement and retires on a same-name release", () => {
	const anchor = quest("5d24b81486f77439c92d6ba8", "Acquaintance");
	const mark = applyCustomQuests([anchor], "regular").find((q) => q.id === "custom-guiding-hand-the-mark")!;
	assert.deepEqual(
		mark.taskRequirements.map((r) => r.task.id),
		["6afff81825e7cd0e1237ebbb"],
	);
	assert.deepEqual(
		mark.objectives.map((o) => o.locations?.[0]?.map.normalizedName),
		["lighthouse", "reserve", "shoreline"],
	);
	assert.ok(mark.objectives.every((o) => o.type === "plantItem" && o.count === 1 && o.locations?.[0]?.position));
	assert.ok(mark.objectives.every((o) => o.locations?.[0]?.source === "estimate"));
	assert.deepEqual(toQuestSummary(mark).itemNeeds, [{ itemId: "6afee583485e0a6ca804e6bc", count: 3, firCount: 0 }]);
	const official = quest("official", mark.name);
	assert.deepEqual(
		applyCustomQuests([anchor, official], "regular").filter((q) => q.name === mark.name),
		[official],
	);
});

test("Blind Ones follows Trails with one shared kill count across three maps and no fixed marker", () => {
	const id = "6afff81825e7cd0e1237ebe3";
	const anchor = quest("5d24b81486f77439c92d6ba8", "Acquaintance");
	const blind = applyCustomQuests([anchor], "pvp-season").find((q) => q.id === id)!;
	assert.deepEqual(
		blind.taskRequirements.map((r) => r.task.id),
		["6afff81825e7cd0e1237ebbb"],
	);
	assert.equal(blind.objectives.length, 1);
	const [objective] = blind.objectives;
	assert.equal(objective.type, "shoot");
	assert.equal(objective.count, 2);
	assert.deepEqual(
		objective.maps?.map((m) => m.normalizedName),
		["woods", "lighthouse", "reserve"],
	);
	assert.deepEqual(objective.locations, []);
	const real = quest(id, "Official title");
	assert.deepEqual(
		applyCustomQuests([anchor, real], "pvp-season").filter((q) => q.id === id),
		[real],
	);
});

test("reviewed prerequisites resolve for single-quest detail reads and defer to published gates", () => {
	const viewership = quest("675c15fbf7da9792a4059871", "Provide Viewership");
	const cheer = quest("6b23954a94fc85aa490af7d4", "Cheer Up");
	for (const [record, mode, expected, status] of [
		[viewership, "regular", "66058cb5ae4719735349b9e8", "active"],
		[viewership, "pve", "6834158f2f0e2a7eb90b62c8", "active"],
		[cheer, "pvp-season", "6b23950e626dbe7e720e00a7", "complete"],
	] as const) {
		const [prepared] = prepareQuestDataForMode([record], mode);
		assert.deepEqual(
			prepared.taskRequirements.map((r) => [r.task.id, ...r.status]),
			[[expected, status]],
		);
		const published = [{ task: { id: "provider", name: "Published" }, status: ["complete"] }];
		assert.deepEqual(
			prepareQuestDataForMode([{ ...record, taskRequirements: published }], mode)[0].taskRequirements,
			published,
		);
	}
	assert.deepEqual(prepareQuestDataForMode([viewership], "pvp-season")[0].taskRequirements, []);
	assert.deepEqual(prepareQuestDataForMode([cheer], "regular")[0].taskRequirements, []);
	assert.deepEqual(viewership.taskRequirements, []);
});

test("Information Source reaches a complete fallback in PvP and keeps official Getting Acquainted in PvE and KORD", () => {
	const info = quest("63966faeea19ac7ed845db2c", "Information Source");
	const other = quest("6a88255e8636c03a2d09ba37", "To the Light - The Other Side");
	const getting = quest("625d700cc48e6c62a440fab5", "To the Light - Getting Acquainted", {
		taskRequirements: [{ task: { id: other.id, name: other.name }, status: ["complete"] }],
	});
	const fallback = prepareQuestDataForMode([info], "regular");
	assert.equal(fallback.find((q) => q.id === info.id)?.taskRequirements[0].task.id, getting.id);
	assert.equal(fallback.find((q) => q.id === getting.id)?.taskRequirements[0].task.id, "custom-ttl-the-other-side");
	for (const q of fallback)
		for (const r of q.taskRequirements)
			assert.ok(
				fallback.some((x) => x.id === r.task.id),
				r.task.id,
			);
	for (const mode of ["pve", "pvp-season"] as const) {
		const prepared = prepareQuestDataForMode([info, getting, other], mode);
		assert.equal(prepared.length, 3);
		assert.equal(prepared.find((q) => q.id === info.id)?.taskRequirements[0].task.id, getting.id);
		assert.deepEqual(prepared.find((q) => q.id === getting.id)?.taskRequirements, getting.taskRequirements);
		assert.deepEqual(prepareQuestDataForMode([getting], mode)[0].taskRequirements, getting.taskRequirements);
	}
});

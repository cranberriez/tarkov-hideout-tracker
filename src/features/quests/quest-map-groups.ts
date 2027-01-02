import type { QuestMapLocation, QuestWorkspaceQuest } from "@/types/quests";

export const NO_QUEST_MAP_GROUP_KEY = "__no-map";

export interface QuestMapGroup {
	key: string;
	name: string;
	aliases: string[];
}

function normalizeMapValue(value: string) {
	return value
		.trim()
		.toLowerCase()
		.replace(/[\s_]+/g, "-");
}

export function getQuestMapGroupKey(value: string) {
	const normalized = normalizeMapValue(value);
	const compact = normalized.replace(/[^a-z0-9]/g, "");

	if (normalized.includes("ground-zero") || compact.includes("groundzero")) {
		return "ground-zero";
	}

	if (compact === "thelabdark" || compact === "laboratory") return "the-lab";

	if (normalized.includes("factory") || compact.includes("factory")) {
		return "factory";
	}

	return normalized;
}

export function isLocationOnMap(location: QuestMapLocation, mapKey: string) {
	return (
		getQuestMapGroupKey(location.map.normalizedName) === mapKey || getQuestMapGroupKey(location.map.name) === mapKey
	);
}

export function getQuestMapGroup(map: QuestWorkspaceQuest["map"]): QuestMapGroup {
	if (!map) {
		return { key: NO_QUEST_MAP_GROUP_KEY, name: "Any Map", aliases: [] };
	}

	const normalizedNameKey = getQuestMapGroupKey(map.normalizedName);
	const displayNameKey = getQuestMapGroupKey(map.name);

	if (normalizedNameKey === "ground-zero" || displayNameKey === "ground-zero") {
		return { key: "ground-zero", name: "Ground Zero", aliases: [map.normalizedName] };
	}

	if (normalizedNameKey === "the-lab" || displayNameKey === "the-lab")
		return { key: "the-lab", name: "The Lab", aliases: [map.normalizedName] };

	if (normalizedNameKey === "factory" || displayNameKey === "factory") {
		return { key: "factory", name: "Factory", aliases: [map.normalizedName] };
	}

	return { key: normalizedNameKey, name: map.name, aliases: [map.normalizedName] };
}

export function getQuestMapGroupsForQuest(quest: QuestWorkspaceQuest): QuestMapGroup[] {
	const groups = new Map<string, QuestMapGroup>();

	const addGroup = (group: QuestMapGroup) => {
		const existing = groups.get(group.key);
		if (!existing) {
			groups.set(group.key, { ...group, aliases: [...group.aliases] });
			return;
		}

		for (const alias of group.aliases) {
			if (!existing.aliases.includes(alias)) existing.aliases.push(alias);
		}
	};

	if (quest.map) addGroup(getQuestMapGroup(quest.map));

	const objectiveMaps =
		"objectives" in quest ? quest.objectives.flatMap((objective) => objective.maps ?? []) : quest.objectiveMaps;
	for (const map of objectiveMaps) {
		addGroup(getQuestMapGroup(map));
	}

	if (groups.size === 0) {
		addGroup(getQuestMapGroup(null));
	}

	return [...groups.values()].sort((a, b) => {
		if (a.key === NO_QUEST_MAP_GROUP_KEY) return 1;
		if (b.key === NO_QUEST_MAP_GROUP_KEY) return -1;
		return a.name.localeCompare(b.name);
	});
}

export function formatQuestMapSummary(quest: QuestWorkspaceQuest, allMapGroups: readonly QuestMapGroup[]) {
	const questGroups = getQuestMapGroupsForQuest(quest);
	if (questGroups.some((group) => group.key === NO_QUEST_MAP_GROUP_KEY)) return "ANY";

	const concreteMapGroups = allMapGroups.filter((group) => group.key !== NO_QUEST_MAP_GROUP_KEY);
	if (concreteMapGroups.length === 0) {
		return questGroups.map((group) => group.name).join(" · ") || "ANY";
	}

	const questMapKeys = new Set(questGroups.map((group) => group.key));
	const excludedMapGroups = concreteMapGroups
		.filter((group) => !questMapKeys.has(group.key))
		.sort((a, b) => a.name.localeCompare(b.name));

	if (excludedMapGroups.length === 0) return "ANY";
	if (excludedMapGroups.length <= 2) {
		return `Any Map, EXCEPT (${excludedMapGroups.map((group) => group.name).join(", ")})`;
	}

	return questGroups.map((group) => group.name).join(" · ");
}

export function questMatchesSelectedMapGroups(
	quest: QuestWorkspaceQuest,
	selectedMaps: ReadonlySet<string>,
	blocked?: ReadonlySet<string>,
) {
	if (!selectedMaps.size && !blocked?.size) return true;

	const groups = getQuestMapGroupsForQuest(quest);
	if (groups.some((group) => group.key === NO_QUEST_MAP_GROUP_KEY)) return true;

	return groups.some(
		(group) =>
			!blocked?.has(group.key) &&
			(!selectedMaps.size ||
				selectedMaps.has(group.key) ||
				(group.key === "the-lab" && selectedMaps.has("the-lab-dark"))),
	);
}

export function buildQuestMapGroups(quests: QuestWorkspaceQuest[], includeNoMap = false) {
	const groups = new Map<string, QuestMapGroup>();

	for (const quest of quests) {
		for (const group of getQuestMapGroupsForQuest(quest)) {
			if (group.key === NO_QUEST_MAP_GROUP_KEY && !includeNoMap) continue;

			const existing = groups.get(group.key);

			if (!existing) {
				groups.set(group.key, { ...group, aliases: [...group.aliases] });
				continue;
			}

			for (const alias of group.aliases) {
				if (!existing.aliases.includes(alias)) existing.aliases.push(alias);
			}
		}
	}

	return [...groups.values()].sort((a, b) => {
		if (a.key === NO_QUEST_MAP_GROUP_KEY) return 1;
		if (b.key === NO_QUEST_MAP_GROUP_KEY) return -1;
		return a.name.localeCompare(b.name);
	});
}

const tourMaps = [
	"ground-zero",
	"streets-of-tarkov",
	"interchange",
	"customs",
	"factory",
	"woods",
	"shoreline",
	"reserve",
	"lighthouse",
	"terminal",
];
const lateMaps = ["the-lab", "icebreaker", "the-labyrinth", "end-of-the-line"];

export function orderQuestMaps<T extends { key: string; name: string }>(maps: readonly T[]) {
	function rank(key: string) {
		const tour = tourMaps.indexOf(key);
		if (tour >= 0) return tour;
		return tourMaps.length + 1 + lateMaps.indexOf(key);
	}
	return [...maps].sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name));
}

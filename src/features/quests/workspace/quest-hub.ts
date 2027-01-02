import { orderQuestsByPrerequisites } from "../../../lib/quests/quest-ordering";
import type { SeasonId } from "@/lib/cfg/seasons";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { MAP_EXPLORER_MAPS } from "../../../lib/cfg/map-explorer";
import { getCombinedMapKey } from "../quest-map-match";
import { orderQuestMaps, getQuestMapGroupsForQuest, NO_QUEST_MAP_GROUP_KEY } from "../quest-map-groups";

export interface HubGroup {
	key: string;
	name: string;
	quests: QuestWorkspaceQuest[];
}

// Keep event membership separate from trader tabs. Resolve only against the current mode's index.
const winterIds = new Set([
	"6b23954a94fc85aa490af7d4",
	"6b23950e626dbe7e720e00a7",
	"6b2396a07833ef20140f9f64",
	"6b239795eceaeca68203fa4d",
]);

function lineName(quest: QuestWorkspaceQuest) {
	return quest.normalizedName.toLowerCase().replace(/^season-\d+-/, "");
}

export function visibleForSeason(quest: QuestWorkspaceQuest, season: SeasonId | null) {
	if (!season) return true;
	const name = lineName(quest);
	if (season === "season-1")
		return (
			!winterIds.has(quest.id) &&
			quest.id !== "6afff81825e7cd0e1237ed7f" &&
			!name.startsWith("untar-control-") &&
			!name.startsWith("the-guiding-hand-") &&
			quest.map?.normalizedName !== "end-of-the-line"
		);
	return !name.startsWith("kord-breach-");
}

// Labrys access and side quests take place outside the bunker.
const labyrinth = new Set([
	"67a09636b8725511260bc421",
	"67a0964e972c11a3f507731b",
	"67a096577e86e067eb045733",
	"67a0967c003a9986cb0f5ac1",
	"67a096ed77dd677f600804ba",
	"67a0970744893b9f3f0d9b68",
]);

export function buildQuestHub(
	view: "events" | "lines" | "maps",
	quests: QuestWorkspaceQuest[],
	season: SeasonId | null = null,
	previewSeason: SeasonId | null = null,
): HubGroup[] {
	if (view === "events") {
		const result: HubGroup[] = [];
		const winter = quests.filter((q) => winterIds.has(q.id));
		const displayed = season ?? previewSeason;
		if (displayed) {
			const first = displayed === "season-1";
			result.push({
				key: displayed,
				name: first ? "Season 1 · KORD Breach" : "Season 2 · UNTAR Control",
				quests: season ? quests.filter((q) => lineName(q).startsWith(first ? "kord-breach-" : "untar-control-")) : [],
			});
		}
		if (season !== "season-1" && (winter.length || previewSeason === "season-2")) {
			result.unshift({ key: "winter", name: "Christmas 2026", quests: winter });
		}
		return result;
	}
	const groups = new Map<string, HubGroup>();
	function group(key: string, name: string) {
		let entry = groups.get(key);
		if (!entry) {
			entry = { key, name, quests: [] };
			groups.set(key, entry);
		}
		return entry;
	}
	if (view === "maps") {
		for (const map of MAP_EXPLORER_MAPS) group(getCombinedMapKey(map.key), map.name);
	} else {
		group("the-labyrinth", "The Labyrinth");
		group("icebreaker", "Icebreaker");
		if (season !== "season-1") group("end-of-the-line", "The End of the Line");
	}
	for (const quest of quests) {
		const maps = getQuestMapGroupsForQuest(quest);
		const keys = new Set<string>();
		// The opening steps take place on other maps. The catalog has no series field.
		if (view === "lines" && quest.normalizedName.startsWith("the-guiding-hand-")) keys.add("end-of-the-line");
		if (view === "lines" && labyrinth.has(quest.id)) keys.add("the-labyrinth");
		for (const map of maps) {
			if (map.key === NO_QUEST_MAP_GROUP_KEY) continue;
			const key = getCombinedMapKey(map.key);
			if (season === "season-1" && key === "end-of-the-line") continue;
			if (view === "maps") group(key, map.name);
			// A generic extraction objective can cover every map without belonging to any storyline.
			if (
				view === "maps" ||
				(quest.map && getCombinedMapKey(quest.map.normalizedName) === key) ||
				(maps.length === 1 && !quest.map)
			)
				keys.add(key);
		}
		for (const key of keys) {
			const entries = groups.get(key)?.quests;
			if (view === "lines" && quest.normalizedName === "the-guiding-hand-trails") entries?.unshift(quest);
			else entries?.push(quest);
		}
	}
	if (view === "lines") {
		for (const group of groups.values()) {
			if (group.key !== "end-of-the-line") group.quests = orderQuestsByPrerequisites(group.quests);
		}
	}
	return view === "maps" ? orderQuestMaps([...groups.values()]) : [...groups.values()];
}

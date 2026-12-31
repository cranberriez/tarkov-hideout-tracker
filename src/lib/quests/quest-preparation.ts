import type { TarkovDataMode } from "@/types/common";
import type { FullQuest } from "@/types/quests";
import customQuestData from "../data/custom-quests.json";
import factionOverrideData from "../data/quest-faction-overrides.json";
import questSeriesData from "../data/quest-series.json";
import removedQuestData from "../data/removed-quests.json";
import { GAME_MODE_CONFIG } from "../game-mode";
import { applyCustomQuests } from "./custom-quests";
import { COLLECTOR_POSTERS, withCollectorPosters } from "./collector";
import { applyQuestFactionOverrides } from "./quest-faction-overrides";
import { prepareQuestSeriesForGameMode } from "./quest-series";

// Full catalogs and bounded detail reads must produce the same edges. Each ID is
// scoped to its published mode, including the two different Easy Money IDs.
const missingPrerequisites = [
	// https://escapefromtarkov.fandom.com/wiki/Cheer_Up_(2026)
	{
		id: "6b23954a94fc85aa490af7d4",
		modes: [GAME_MODE_CONFIG.KORD.dataMode],
		task: { id: "6b23950e626dbe7e720e00a7", name: "Christmas Dinner" },
		status: "complete",
	},
	// https://escapefromtarkov.fandom.com/wiki/Provide_Viewership
	{
		id: "675c15fbf7da9792a4059871",
		modes: [GAME_MODE_CONFIG.PVP.dataMode],
		task: { id: "66058cb5ae4719735349b9e8", name: "Easy Money - Part 2 [PVP ZONE]" },
		status: "active",
	},
	{
		id: "675c15fbf7da9792a4059871",
		modes: [GAME_MODE_CONFIG.PVE.dataMode],
		task: { id: "6834158f2f0e2a7eb90b62c8", name: "Easy Money - Part 2 [PVE ZONE]" },
		status: "active",
	},
	// https://escapefromtarkov.fandom.com/wiki/Information_Source
	{
		id: "63966faeea19ac7ed845db2c",
		modes: Object.values(GAME_MODE_CONFIG)
			.filter((mode) => mode.hasLightkeeper)
			.map((mode) => mode.dataMode),
		task: { id: "625d700cc48e6c62a440fab5", name: "To the Light - Getting Acquainted" },
		status: "complete",
	},
];

function withMissingPrerequisite(quest: FullQuest, mode: TarkovDataMode): FullQuest {
	if (quest.taskRequirements.length) return quest;
	const rule = missingPrerequisites.find((entry) => entry.id === quest.id && entry.modes.includes(mode));
	if (!rule) return quest;
	return { ...quest, taskRequirements: [{ task: { ...rule.task }, status: [rule.status] }] };
}

/** Apply the reviewed custom, faction and series corrections shared by quest read models. */
export function prepareQuestDataForMode(quests: FullQuest[], mode: TarkovDataMode): FullQuest[] {
	const corrected = applyCustomQuests(quests, mode).map((quest) =>
		withMissingPrerequisite(withCollectorPosters(quest, mode), mode),
	);
	return prepareQuestSeriesForGameMode(applyQuestFactionOverrides(corrected), mode);
}

function fnv1a(text: string) {
	let hash = 0x811c9dc5;
	for (let index = 0; index < text.length; index++) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

/**
 * Identifies the reviewed data that shapes prepared quests. Include it in any cache key
 * that stores prepared quest output so edits to that data cannot serve stale results.
 */
export const QUEST_PREPARATION_REVISION = fnv1a(
	JSON.stringify([
		customQuestData,
		missingPrerequisites,
		factionOverrideData,
		questSeriesData,
		removedQuestData,
		GAME_MODE_CONFIG,
		COLLECTOR_POSTERS,
	]),
);

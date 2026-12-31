import type { QuestPrerequisite } from "@/types/quests";

// https://escapefromtarkov.fandom.com/wiki/Consolation_Prize
// All three feeds currently omit this fork. Never put both alternatives into the AND list.
const consolation = [
	{ status: "complete", faction: "BEAR", task: { id: "67af4c1a6c3ebfd8e6034916", name: "Profit Retention" } },
	{ status: "complete", faction: "USEC", task: { id: "67af4c1991ee75c6d7060a16", name: "Get a Foothold" } },
] as const;

// https://escapefromtarkov.fandom.com/wiki/The_Huntsman_Path_-_Big_Game
// https://escapefromtarkov.fandom.com/wiki/The_Huntsman_Path_-_Crooked_Cop
const huntsman = [
	{ status: "active", faction: "BEAR", task: { id: "5d25e43786f7740a212217fa", name: "The Huntsman Path - Justice" } },
	{ status: "active", faction: "USEC", task: { id: "5d25e2c386f77443e7549029", name: "The Huntsman Path - Trophy" } },
] as const;

type Quest = { id: string; taskRequirements: QuestPrerequisite[] };

export function factionAlternatives(quest: Quest) {
	if (quest.taskRequirements.length) return null;
	switch (quest.id) {
		case "67af4c1d8c9482eca103e477":
			return consolation;
		case "64e7b971f9d6fa49d6769b44":
		case "6578eb36e5020875d64645cd":
			return huntsman;
		default:
			return null;
	}
}

/** Derive the character-specific edge after loading the shared, mode-scoped catalog. */
export function withFactionPrerequisite<T extends Quest>(quest: T, faction: string | null): T {
	const branch = factionAlternatives(quest)?.find((entry) => entry.faction === faction);
	if (!branch) return quest;
	return { ...quest, taskRequirements: [{ task: branch.task, status: [branch.status] }] };
}

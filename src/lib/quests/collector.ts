import type { TarkovDataMode } from "../../types/common";
import type { FullQuest, QuestObjectiveItemType } from "../../types/quests";

/** The Collector (Kappa) quest; its hand-ins are tracked by the Kappa checklist, not quest progress. */
export const COLLECTOR_QUEST_ID_BY_MODE: Record<TarkovDataMode, string> = {
	regular: "5c51aac186f77432ea65c552",
	pve: "5c51aac186f77432ea65c552",
	"pvp-season": "5c51aac186f77432ea65c552",
};

// Patch 1.4 hand-ins missing from the provider. https://escapefromtarkov.fandom.com/wiki/Collector
export const COLLECTOR_POSTERS = [
	["67f924a9154a04c33b0a3c57", "Killa fangirl poster"],
	["67f924adb45d94a2600a8cc8", "Grenade girl poster"],
	["67f924b1b07831a6ef0ce317", "Unusual leather rig poster"],
	["6ad9cdece1f879d17605ca4c", "Valkyrie poster"],
	["6b224d374527311f79d8a0b5", "Vvedenskaya poster"],
] as const;

export function withCollectorPosters(quest: FullQuest, mode: TarkovDataMode): FullQuest {
	// Compact search rows omit objectives, so there are no hand-ins to supplement.
	if (quest.id !== COLLECTOR_QUEST_ID_BY_MODE[mode] || !quest.objectives?.length) return quest;
	const handIns = quest.objectives.filter((objective) => objective.type === "giveItem");
	if (!handIns.length) return quest;
	const additions: QuestObjectiveItemType[] = [];
	for (const [itemId, name] of COLLECTOR_POSTERS) {
		// The workspace index projects only descriptions, without item IDs.
		const present = handIns.some((objective) =>
			"itemIds" in objective
				? objective.itemIds.includes(itemId)
				: objective.description.toLowerCase().includes(name.toLowerCase()),
		);
		if (present) continue;
		additions.push({
			id: `collector-${itemId}`,
			type: "giveItem",
			description: `Hand over the found in raid ${name}`,
			optional: false,
			count: 1,
			foundInRaid: true,
			itemIds: [itemId],
		});
	}
	return additions.length ? { ...quest, objectives: [...quest.objectives, ...additions] } : quest;
}

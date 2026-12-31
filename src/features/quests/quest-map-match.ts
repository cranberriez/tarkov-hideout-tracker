import type { QuestMapLocation, QuestWorkspaceQuest } from "@/types/quests";
import { getQuestMapGroupKey, getQuestMapGroupsForQuest } from "./quest-map-groups";

export const getCombinedMapKey = getQuestMapGroupKey;

export function isQuestOnMap(quest: QuestWorkspaceQuest, mapKey: string) {
	return getQuestMapGroupsForQuest(quest).some((map) => getCombinedMapKey(map.key) === getCombinedMapKey(mapKey));
}

export function isObjectiveLocationOnMap(location: QuestMapLocation, mapKey: string) {
	return [location.map.normalizedName, location.map.name].some(
		(value) => getCombinedMapKey(value) === getCombinedMapKey(mapKey),
	);
}

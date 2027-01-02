import type { FullQuestObjective, QuestObjectiveShootType } from "@/types/quests";
import { getCombinedMapKey, isObjectiveLocationOnMap } from "../../../quests/quest-map-match";
import type { MapMarker } from "../../tarkov-map";

export function targetOf(objective: QuestObjectiveShootType) {
	// Provider target names can include several aliases for the same enemy.
	const common = /^(?:Eliminate|Kill) (?:\d+ )?(Scavs?|PMC operatives?|Rogues?)\b/i.exec(objective.description);
	if (common) return common[1];
	return objective.targetNames?.length
		? [...new Set(objective.targetNames)].join(" / ")
		: objective.target || "Any target";
}

export function isKillOnMap(objective: FullQuestObjective, mapKey: string): objective is QuestObjectiveShootType {
	if (
		objective.type !== "shoot" ||
		!("target" in objective) ||
		!objective.count ||
		("shotType" in objective && objective.shotType && objective.shotType.toLowerCase() !== "kill")
	)
		return false;
	if (objective.maps?.length) {
		const key = getCombinedMapKey(mapKey);
		return objective.maps.some((map) =>
			[map.normalizedName, map.name].some((value) => getCombinedMapKey(value) === key),
		);
	}
	return (
		!objective.locations?.length || objective.locations.some((location) => isObjectiveLocationOnMap(location, mapKey))
	);
}

// Height is invisible in the stacked view, so different floors can share a projected spot.
export function separateQuestMarkers(markers: MapMarker[]): MapMarker[] {
	const spot = ({ position: { x, z } }: MapMarker) => x.toFixed(1) + "|" + z.toFixed(1);
	const groups = new Map<string, MapMarker[]>();
	for (const marker of markers) {
		const key = spot(marker);
		const group = groups.get(key);
		if (group) group.push(marker);
		else groups.set(key, [marker]);
	}
	return markers.map((marker) => {
		const group = groups.get(spot(marker))!;
		return group.length === 1 ? marker : { ...marker, slot: { index: group.indexOf(marker), of: group.length } };
	});
}

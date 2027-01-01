import type { DerivedQuestItemState, QuestAnyOfGroupEntry } from "@/lib/quests/quest-item-index";
import type { ItemSourceFilter } from "@/lib/stores/useUserStore";
import { forEachStationRequirement, type PoolingOptions } from "../../lib/utils/item-pooling";
import type { SaveReason } from "./demand/item-demand-model";

export function ownedForQuestGroup(
	group: Pick<QuestAnyOfGroupEntry, "itemIds" | "additionalItemIds" | "isFirRequired">,
	counts: Readonly<Record<string, { have: number; haveFir: number }>>,
) {
	const eligible = new Set([...group.itemIds, ...(group.additionalItemIds ?? [])]);
	let owned = 0;
	for (const id of eligible) {
		const stock = counts[id];
		if (stock) owned += stock.haveFir + (group.isFirRequired ? 0 : stock.have);
	}
	return owned;
}

/** Use the same filtered requirements for checklist totals and inventory explanations.
 * The specific-item index already excludes any-of objectives.
 */
export function checklistRequirements(
	hideout: PoolingOptions,
	quests: readonly Pick<DerivedQuestItemState, "itemId" | "relatedQuests" | "pinnedRequiredCount">[],
	source: ItemSourceFilter,
	pinnedOnly: boolean,
) {
	const result = new Map<string, SaveReason[]>();
	function add(id: string, reason: SaveReason) {
		const reasons = result.get(id) ?? [];
		reasons.push(reason);
		result.set(id, reasons);
	}
	if (source !== "quest") {
		forEachStationRequirement(hideout, (station, level, req) =>
			add(req.itemId, {
				id: req.id,
				kind: "hideout",
				station,
				label: station.name + " Level " + level,
				count: req.count,
				firCount: req.isFir ? req.count : 0,
				tool: req.isTool,
				now: level === (hideout.stationLevels[station.id] ?? 0) + 1,
			}),
		);
	}
	const pinnedIds = new Set<string>();
	for (const state of quests) {
		if (state.pinnedRequiredCount > 0) pinnedIds.add(state.itemId);
		for (const quest of state.relatedQuests) {
			if (!quest.isActive || ((source === "hideout" || pinnedOnly) && !quest.isPinnedOverride)) continue;
			add(state.itemId, {
				kind: "quest",
				id: quest.questId,
				questId: quest.questId,
				label: quest.questName,
				count: quest.requiredCount,
				firCount: quest.requiredFirCount,
				now: quest.status === "available",
				minPlayerLevel: quest.minPlayerLevel,
			});
		}
	}
	if (pinnedOnly) for (const id of result.keys()) if (!pinnedIds.has(id)) result.delete(id);
	return result;
}

import type { FullQuest, QuestItemNeed, QuestSummary, RaidObjective } from "@/types/quests";

/** A find and its hand-in describe the same stock. Separate deliveries and placements consume stock. */
export function questItemNeeds(objectives: FullQuest["objectives"]): QuestItemNeed[] | undefined {
	const groups = new Map<string, { find: number; deliver: number; findFir: number; deliverFir: number }>();
	for (const o of objectives) {
		if (o.optional || !("itemIds" in o) || !["findItem", "giveItem", "plantItem"].includes(o.type)) continue;
		if (
			o.itemIds.length !== 1 ||
			o.isPartial ||
			(o.totalItemCount ?? 1) !== 1 ||
			!Number.isSafeInteger(o.count) ||
			o.count < 1
		)
			continue;
		const id = o.itemIds[0];
		if (!id) continue;
		const group = groups.get(id) ?? { find: 0, deliver: 0, findFir: 0, deliverFir: 0 };
		const find = o.type === "findItem";
		group[find ? "find" : "deliver"] += o.count;
		if (o.foundInRaid) group[find ? "findFir" : "deliverFir"] += o.count;
		groups.set(id, group);
	}
	return groups.size
		? Array.from(groups, ([itemId, g]) => ({
				itemId,
				count: Math.max(g.find, g.deliver),
				firCount: Math.max(g.findFir, g.deliverFir),
			}))
		: undefined;
}

export function eligibleQuestStock(need: QuestItemNeed, owned?: { have: number; haveFir: number }) {
	if (!owned) return 0;
	return owned.haveFir + (need.firCount ? Math.min(owned.have, need.count - need.firCount) : owned.have);
}

/** Only preview explicitly named items. Generic hand-ins often repeat a find objective. */
export function questItemPreview(objectives: FullQuest["objectives"]): string | undefined {
	const items = new Set<string>();
	for (const objective of objectives) {
		if (
			objective.optional ||
			!("foundInRaid" in objective) ||
			(objective.type !== "findItem" && objective.type !== "giveItem")
		)
			continue;
		const { count, description, foundInRaid } = objective;
		if (!Number.isSafeInteger(count) || count < 1) continue;
		const name = /^(?:Find the items?(?: in raid)?|Hand over the (?:found in raid )?items?):\s*(.+)$/i
			.exec(description)?.[1]
			?.trim();
		if (!name) continue;
		items.add(`${count.toLocaleString("en-US")}× ${name}${foundInRaid ? " (FIR)" : ""}`);
	}
	return [...items].join(" · ") || undefined;
}

export function raidObjectives(objectives: FullQuest["objectives"]): RaidObjective[] {
	let start = 0;
	return objectives.map((o) => {
		const length = o.description.length;
		const maps = [...new Set((o.maps ?? []).map((m) => m.normalizedName))];
		const need = o.type === "findItem" || o.type === "giveItem" ? questItemNeeds([o])?.[0] : undefined;
		const row = {
			id: o.id,
			type: o.type,
			start,
			length,
			maps: maps.length ? maps : undefined,
			count: o.count,
			optional: o.optional || undefined,
			itemId: need?.itemId,
			fir: need?.firCount ? true : undefined,
		};
		start += length + 1;
		return row;
	});
}

export function toQuestSummary(quest: FullQuest): QuestSummary {
	const maps = new Map(
		quest.objectives.flatMap((objective) => (objective.maps ?? []).map((map) => [JSON.stringify(map), map] as const)),
	);
	return {
		id: quest.id,
		name: quest.name,
		normalizedName: quest.normalizedName,
		removed: quest.removed,
		taskImageLink: quest.taskImageLink,
		minPlayerLevel: quest.minPlayerLevel,
		kappaRequired: quest.kappaRequired,
		lightkeeperRequired: quest.lightkeeperRequired,
		factionName: quest.factionName,
		experience: quest.experience,
		map: quest.map,
		trader: quest.trader,
		taskRequirements: quest.taskRequirements,
		failConditions: quest.failConditions,
		traderRequirements: quest.traderRequirements,
		otherRequirements: quest.otherRequirements,
		requiredPrestige: quest.requiredPrestige,
		objectiveTypes: [...new Set(quest.objectives.map((objective) => objective.type))],
		objectiveCount: quest.objectives.length,
		itemPreview: questItemPreview(quest.objectives),
		itemNeeds: questItemNeeds(quest.objectives),
		hasMappedLocation:
			quest.objectives.some(
				(o) =>
					("hasMappedLocation" in o && o.hasMappedLocation === true) ||
					o.locations?.some((location) => !!location.position),
			) || undefined,
		raidObjectives: raidObjectives(quest.objectives),
		objectiveSearchText: quest.objectives.map((objective) => objective.description).join(" "),
		objectiveMaps: [...maps.values()],
		hasRequiredKeys: quest.objectives.some((objective) => !!objective.requiredKeyIds?.length),
		keyedObjectiveTypes: [
			...new Set(
				quest.objectives
					.filter((objective) => objective.requiredKeyIds?.some((group) => group.length))
					.map((objective) => objective.type),
			),
		],
	};
}

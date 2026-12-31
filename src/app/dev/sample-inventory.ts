import type { ItemSummary } from "@/types/items";
import type { UploaderSummaryData } from "@/types/uploader";
import { isCurrencyItem } from "../../features/hideout/station-model";
import { buildItemDemand, type DemandProfile, type KappaDemand } from "../../features/items/demand/item-demand-model";
import type { InventoryCounts } from "../../features/items/inventory/inventory-model";

export const SAMPLE_SIZE = 50;
export const REQUIRED_TARGET = Math.round(SAMPLE_SIZE * 0.6);

function draw(ids: string[], count: number, random: () => number) {
	const picked: string[] = [];
	while (ids.length && picked.length < count) {
		const index = Math.floor(random() * ids.length);
		picked.push(ids[index]);
		ids[index] = ids[ids.length - 1];
		ids.pop();
	}
	return picked;
}

/** Probe one FiR copy per possible requirement, after existing inventory has been credited. */
export function sampleInventory(
	items: readonly ItemSummary[],
	data: UploaderSummaryData,
	profile: DemandProfile,
	owned: InventoryCounts,
	kappa: KappaDemand,
	random = Math.random,
) {
	const candidates = new Set<string>();
	for (const station of data.stations)
		for (const level of station.levels)
			for (const requirement of level.itemRequirements) candidates.add(requirement.itemId);
	for (const quest of data.quests)
		for (const objective of quest.objectives)
			if (objective.type === "giveItem") for (const id of objective.itemIds) candidates.add(id);

	const loot = items.filter((item) => !item.questOnly && !isCurrencyItem(item));
	const stacks = loot
		.filter((item) => candidates.has(item.id))
		.map((item) => ({ item, quantity: 1, foundInRaid: "yes" as const }));
	const { rows } = buildItemDemand(stacks, items, data, profile, owned, undefined, kappa);
	const needed = rows.filter((row) => row.category === "keep").map((row) => row.item.id);
	const other = loot.filter((item) => !candidates.has(item.id)).map((item) => item.id);
	const required = draw(needed, REQUIRED_TARGET, random);
	const extras = draw(other, SAMPLE_SIZE - required.length, random);
	return [
		...required.map((itemId) => ({ itemId, required: true, fir: true })),
		...extras.map((itemId) => ({ itemId, required: false, fir: random() < 0.5 })),
	];
}

import type { Snapshot } from "../../../catalog-generator/src/model";
import type { ItemAmountRef } from "@/types/recipes";

function byId(a: { id: string }, b: { id: string }) {
	return a.id.localeCompare(b.id);
}

/** Follow all acquisition paths for this station's inputs, including power requirements. */
export function stationGraph(
	{ crafts, barters, updatedAt }: Pick<Snapshot, "crafts" | "barters" | "updatedAt">,
	stationId: string,
	extraItemIds: readonly string[],
) {
	const inputs = new Map<string, ItemAmountRef[]>();
	function index(output: string, requirements: ItemAmountRef[]) {
		const list = inputs.get(output);
		if (list) list.push(...requirements);
		else inputs.set(output, [...requirements]);
	}
	const needed = new Set(extraItemIds);
	for (const craft of crafts) {
		index(craft.productItemId, craft.requiredItems);
		if (craft.stationId === stationId) {
			for (const input of craft.requiredItems) needed.add(input.itemId);
		}
	}
	for (const barter of barters) index(barter.offeredItemId, barter.requiredItems);
	// Set iteration visits new inputs exactly once, including cycles between crafts and barters.
	for (const id of needed) {
		for (const input of inputs.get(id) ?? []) needed.add(input.itemId);
	}
	return {
		crafts: {
			updatedAt: updatedAt.crafts,
			data: crafts.filter((c) => c.stationId === stationId || needed.has(c.productItemId)).sort(byId),
		},
		barters: { updatedAt: updatedAt.barters, data: barters.filter((b) => needed.has(b.offeredItemId)).sort(byId) },
	};
}

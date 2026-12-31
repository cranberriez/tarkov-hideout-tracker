import { useUserStore } from "../../../lib/stores/useUserStore";
import { profileStorageScope, type ProfileStorageScope } from "../../../lib/seasons/profile-scope";
import type { InventoryCounts, InventoryTile } from "./inventory-model";

export interface Removal {
	before: InventoryCounts;
	after: InventoryCounts;
	scope: ProfileStorageScope;
	message: string;
}

function current(scope: ProfileStorageScope, counts: InventoryCounts) {
	const state = useUserStore.getState();
	return profileStorageScope(state.gameMode, state.selectedSeasonId) === scope && state.itemCounts === counts
		? state
		: null;
}

export function removeStack(
	scope: ProfileStorageScope,
	before: InventoryCounts,
	tile: InventoryTile,
): Removal | undefined {
	const state = current(scope, before);
	const { row, stacks } = tile;
	if (!state || row.checklist) return;
	const nonFir = stacks.includes("nonFir") ? Math.max(0, row.nonFir) : 0;
	const fir = stacks.includes("fir") ? Math.max(0, row.fir) : 0;
	if (!nonFir && !fir) return;
	state.addItemCounts(row.id, -nonFir, -fir);
	const label = row.item?.shortName || row.item?.name || row.id;
	const kind = fir && nonFir ? "" : fir ? " FiR" : " non-FiR";
	return {
		scope,
		before,
		after: useUserStore.getState().itemCounts,
		message: "Removed " + (fir + nonFir) + kind + " × " + label,
	};
}

export function clearInventory(scope: ProfileStorageScope, before: InventoryCounts): Removal | undefined {
	const state = current(scope, before);
	if (!state) return;
	state.resetItemData();
	return { scope, before, after: useUserStore.getState().itemCounts, message: "Inventory cleared" };
}

export function undoRemoval({ scope, before, after }: Removal) {
	// Never replace later edits or another character's inventory with an older snapshot.
	current(scope, after)?.applyProfilePatch({ itemCounts: before });
}

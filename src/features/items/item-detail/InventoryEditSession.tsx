"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { profileStorageScope } from "@/lib/seasons/profile-scope";
import { useUserStore } from "@/lib/stores/useUserStore";

type Counts = { have: number; haveFir: number };
type Edit = { before: Counts; after: Counts };

function useEdits() {
	return useState<Record<string, Edit>>({});
}

const InventoryEdits = createContext<ReturnType<typeof useEdits> | null>(null);

/** Keep each item's reset point through in-dialog navigation, never across dialog sessions. */
export function InventoryEditSession({ children }: { children: ReactNode }) {
	const edits = useEdits();
	return <InventoryEdits.Provider value={edits}>{children}</InventoryEdits.Provider>;
}

export function useInventoryEdit(itemId: string, owned: Counts) {
	const local = useEdits();
	const [edits, setEdits] = useContext(InventoryEdits) ?? local;
	const scope = useUserStore((state) => profileStorageScope(state.gameMode, state.selectedSeasonId));
	const key = `${scope}:${itemId}`;
	// A newer write to the same stack invalidates Reset rather than overwriting that edit.
	const before = edits[key]?.after === owned ? edits[key].before : owned;
	function save(next: Counts) {
		const state = useUserStore.getState();
		if (profileStorageScope(state.gameMode, state.selectedSeasonId) !== scope) return;
		const current = state.itemCounts[itemId];
		if (current ? current !== owned : owned.have !== 0 || owned.haveFir !== 0) return;
		if (next.have === owned.have && next.haveFir === owned.haveFir) return;
		state.addItemCounts(itemId, next.have - owned.have, next.haveFir - owned.haveFir);
		const after = useUserStore.getState().itemCounts[itemId];
		setEdits((previous) => ({ ...previous, [key]: { before, after } }));
	}
	return {
		save,
		reset: before.have !== owned.have || before.haveFir !== owned.haveFir ? () => save(before) : undefined,
	};
}

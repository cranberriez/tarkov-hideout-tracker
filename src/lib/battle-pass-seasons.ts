import snapshot from "./data/season-1-battle-pass.json";
import locationSummary from "./data/season-1-document-locations.json";
import { documentItemIds } from "../features/battle-pass/lib/battle-pass-inventory";
import { documentLocationArtwork } from "../features/battle-pass/lib/battle-pass-document-artwork";
import { documentMarks, mapOrder, tileSpans } from "../features/battle-pass/lib/battle-pass-display";
import type { SeasonId } from "./cfg/seasons";
import {
	applyCostSwaps,
	type Costs,
	type CostSwaps,
	type PassPage,
} from "../features/battle-pass/lib/battle-pass-model";
function createKordData() {
	const pass = structuredClone(snapshot.battlePass);
	const pages: PassPage[] = pass.pages.map((page) => ({
		...page,
		cells: page.cells.map((tile) => ({
			...tile,

			cost: Object.fromEntries(Object.entries(tile.cost).filter(([, count]) => typeof count === "number")),
		})),
	}));
	const summary = structuredClone(locationSummary);
	return {
		seasonId: "season-1" as SeasonId,
		placeholder: false as const,
		storageKey: "tarkov-battle-pass-season-1-v1",
		pages,
		tiles: pages.flatMap((page) => page.cells),
		/** Snapshot costs before the player's saved document-type swaps. */
		baselineCosts: Object.fromEntries(
			pages.flatMap((page) => page.cells.map((tile) => [tile.id, tile.cost])),
		) as Record<string, Costs>,
		costSwaps: {} as CostSwaps,
		documents: pass.documents,
		documentKeys: pass.documents.map((doc) => doc.key),
		documentItemIds: { ...documentItemIds },
		documentLocationArtwork: structuredClone(documentLocationArtwork),
		documentMarks: structuredClone(documentMarks),
		mapOrder: [...mapOrder],
		tileSpans: { ...tileSpans },
		mapThumbnails: Object.fromEntries(
			mapOrder.map((name) => {
				const slug = name.toLowerCase().replaceAll(" ", "-");
				return [slug, `/images/battle-pass/maps/${slug}.webp`];
			}),
		),
		locations: summary,
		mapNames: summary.mapsByDocumentKey as Record<string, string[]>,
	};
}
export type BattlePassData = ReturnType<typeof createKordData>;
type PendingPass = { seasonId: SeasonId; placeholder: true; storageKey: string; notice: string };
export const BATTLE_PASS_DATA = {
	"season-1": createKordData(),
	"season-2": {
		seasonId: "season-2",
		placeholder: true,
		storageKey: "tarkov-battle-pass-season-2-v1",
		notice: "Rewards and document requirements will appear here once we verify them in game.",
	},
} satisfies Record<SeasonId, BattlePassData | PendingPass>;
export function getBattlePassData<T extends SeasonId>(seasonId: T) {
	return BATTLE_PASS_DATA[seasonId];
}

/** Every pass consumer reads swapped costs; the baseline stays available for display and reset. */
export function withCostSwaps(data: BattlePassData, costSwaps: CostSwaps): BattlePassData {
	if (Object.keys(costSwaps).length === 0) return data;
	const pages = data.pages.map((page) => ({
		...page,
		cells: page.cells.map((tile) =>
			costSwaps[tile.id] ? { ...tile, cost: applyCostSwaps(tile.cost, costSwaps[tile.id], data.documentKeys) } : tile,
		),
	}));
	return { ...data, pages, tiles: pages.flatMap((page) => page.cells), costSwaps };
}

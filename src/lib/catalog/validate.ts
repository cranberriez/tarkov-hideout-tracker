import type { Snapshot } from "../../../catalog-generator/src/model";
import type { TarkovJsonGameMode } from "../game-mode";

export function validateSnapshot(snapshot: Snapshot, mode: TarkovJsonGameMode) {
	const { market, items, quests, stations, crafts, barters, traders, version } = snapshot;
	if (
		snapshot.format !== 1 ||
		!version ||
		snapshot.mode !== mode ||
		market?.mode !== mode ||
		market.version !== version
	)
		throw new Error("Catalog version or mode mismatch");
	if (
		![items, stations, traders, quests, crafts, barters].every(
			(rows) => Array.isArray(rows) && rows.length && new Set(rows.map((row) => row.id)).size === rows.length,
		) ||
		!market.offers ||
		!market.prices ||
		items.some((i) => !Object.hasOwn(market.prices, i.id))
	)
		throw new Error("Incomplete catalog");
	return snapshot;
}

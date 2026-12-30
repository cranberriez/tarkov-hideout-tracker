import type { TarkovJsonGameMode } from "../../lib/game-mode";
import { fetchTarkovJsonDataset, fetchTarkovJsonData } from "./tarkovJson/client";

type Source = Record<string, unknown> & { id: string; name: string };
type Records = Record<string, Source>;

function project(records: Records, fields: string[]) {
	if (!records || !Object.keys(records).length) throw new Error("Missing catalog observation records");
	return Object.fromEntries(
		Object.entries(records).map(([id, row]) => {
			if (!id || row?.id !== id) throw new Error("Invalid catalog observation ID " + id);
			return [
				id,
				Object.fromEntries(fields.filter((field) => Object.hasOwn(row, field)).map((field) => [field, row[field]])),
			];
		}),
	);
}

// The catalog launches this alongside the normal adapters. The JSON client shares
// in-flight requests. Use an allowlist so new market metrics cannot leak into history.
export async function getCatalogObservations(mode: TarkovJsonGameMode) {
	const [items, quests, traders, maps, barters] = await Promise.all([
		fetchTarkovJsonDataset<{ items: Records }>("items", mode),
		fetchTarkovJsonDataset<{ tasks: Records }>("tasks", mode),
		fetchTarkovJsonDataset<Records>("traders", mode),
		fetchTarkovJsonDataset<{ maps: Records }>("maps", mode),
		fetchTarkovJsonData<Array<{ id: string; restockAmount?: number }>>("barters", mode),
	]);
	const mapFields = project(maps.data.maps, [
		"normalizedName",
		"raidDuration",
		"players",
		"bosses",
		"enemies",
		"extracts",
		"transits",
		"locks",
		"padlocks",
		"hazards",
		"switches",
		"stationaryWeapons",
		"btrStops",
		"minPlayerLevel",
		"maxPlayerLevel",
		"accessKeys",
		"accessKeysMinPlayerLevel",
		"spawns",
		"lootContainers",
		"lootLoose",
	]);
	const itemFields = project(items.data.items, [
		"width",
		"height",
		"weight",
		"types",
		"discardLimit",
		"basePrice",
		"categories",
		"handbookCategories",
		"properties",
		"accuracyModifier",
		"recoilModifier",
		"ergonomicsModifier",
		"stackMaxSize",
		"velocity",
		"loudness",
		"hasGrid",
		"backgroundColor",
		"conflictingItems",
		"conflictingSlotIds",
		"conflictingCategories",
		"containsItems",
	]);
	for (const [id, item] of Object.entries(items.data.items)) {
		if (typeof item.description === "string") itemFields[id].description = items.translate(item.description);
		// Trader offers in native currency only. RUB conversions move independently.
		for (const field of ["buyFromTrader", "sellToTrader"]) {
			const offers = item[field];
			if (!Array.isArray(offers)) continue;
			itemFields[id][field] = offers
				.map((offer) => {
					const result = { ...offer };
					delete result.priceRUB;
					return result;
				})
				.sort((a, b) => String(a.trader).localeCompare(String(b.trader)));
		}
	}
	return {
		items: itemFields,
		quests: project(quests.data.tasks, [
			"startRewards",
			"finishRewards",
			"failureOutcome",
			"restartable",
			"neededKeys",
			"availableDelaySecondsMin",
			"availableDelaySecondsMax",
		]),
		traders: project(traders.data, [
			"currency",
			"discount",
			"levels",
			"reputationLevels",
			"buyAllowed",
			"buyProhibited",
		]),
		barters: Object.fromEntries(barters.map((row) => [row.id, { restockAmount: row.restockAmount }])),
		maps: Object.entries(mapFields).map(([id, fields]) => {
			const name = maps.data.maps[id].name;
			if (typeof name !== "string" || !name) throw new Error("Missing map name " + id);
			return { id, name: maps.translate(name), ...fields };
		}),
	};
}

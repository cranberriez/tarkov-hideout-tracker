import { sql } from "drizzle-orm";
import type { TarkovDataMode } from "@/types/common";
import type { HigherLowerItem, HigherLowerPageData } from "@/types/contracts";
import type { ItemPresetPart } from "@/types/items";
import { playableItems, type ValueRow } from "../../lib/games/higher-lower-values";
import { getPostgresDb, type PostgresDatabase } from "../postgres/connection";
import { isMissingAnalyticsSchema } from "./market-analytics";
import { cachedModeRead } from "./mode-read-cache";

function positiveNumber(value: unknown): number | null {
	const number = typeof value === "string" ? Number(value) : value;
	return typeof number === "number" && Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

function readParts(value: unknown): ItemPresetPart[] | null {
	if (!Array.isArray(value) || !value.length) return null;
	const parts = value.filter(
		(part): part is ItemPresetPart =>
			typeof part?.itemId === "string" && Number.isInteger(part?.count) && part.count > 0,
	);
	return parts.length === value.length ? parts : null;
}

function toValueRow(row: Record<string, unknown>): ValueRow | null {
	if (typeof row.id !== "string" || typeof row.name !== "string" || !row.name) return null;
	return {
		id: row.id,
		name: row.name,
		image512pxLink: typeof row.image_512px_link === "string" ? row.image_512px_link : null,
		types: Array.isArray(row.item_types) ? row.item_types.filter((type) => typeof type === "string") : [],
		presetParts: readParts(row.preset_contents),
		defaultPresetId: typeof row.default_preset_id === "string" ? row.default_preset_id : null,
		flea: row.confidence === "high" || row.confidence === "medium" ? positiveNumber(row.median_7d) : null,
		trader: positiveNumber(row.trader_cost),
	};
}

/**
 * Every playable item in one mode. Guns show their default preset's image, and a default preset is dropped
 * when its gun is playable. Values under MIN_ITEM_VALUE and placeholder images are left out.
 */
export async function getHigherLowerPageData(
	mode: TarkovDataMode,
	database?: PostgresDatabase,
): Promise<HigherLowerPageData> {
	try {
		const items = database
			? await readHigherLowerItems(mode, database)
			: await cachedModeRead(
					"higher-lower",
					mode,
					["catalog", "analytics", "offers"],
					() => readHigherLowerItems(mode, getPostgresDb()),
					{
						compress: true,
					},
				);
		return { mode, items, error: null };
	} catch (error) {
		// Missing analytics tables, or catalog columns before migration 0006. Thrown reads are never stored.
		if (!isMissingAnalyticsSchema(error)) throw error;
		return { mode, items: [], error: "Item values need this server's market analytics and catalog migrations." };
	}
}

async function readHigherLowerItems(mode: TarkovDataMode, database: PostgresDatabase): Promise<HigherLowerItem[]> {
	// Every item in the mode is read because preset estimates need their parts' values.
	const result = await database.execute(sql`
		select items.id, items.name, items.image_512px_link, item_modes.item_types, item_modes.preset_contents,
			item_modes.default_preset_id, o.median_7d, o.confidence, rub.cost as trader_cost
		from item_modes
		join items on items.id = item_modes.item_id
		left join item_prices on item_prices.item_id = item_modes.item_id and item_prices.mode = item_modes.mode
		left join lateral (
			select median_7d, confidence from item_market_observations
			where mode = item_modes.mode and item_id = item_modes.item_id and item_modes.on_flea_market is true
			order by calculated_at desc
			limit 1
		) o on true
		left join lateral (
			select min((offer->>'priceRUB')::numeric) as cost
			from jsonb_array_elements(item_prices.trader_purchase_offers) offer
			where offer->>'currency' = 'RUB' and jsonb_typeof(offer->'priceRUB') = 'number'
		) rub on true
		where item_modes.mode = ${mode}`);
	const rows = new Map(result.rows.flatMap((row) => toValueRow(row) ?? []).map((row) => [row.id, row]));
	return playableItems(rows);
}

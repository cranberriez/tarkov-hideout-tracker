import "server-only";

import { and, eq, getTableColumns, inArray, isNotNull, sql } from "drizzle-orm";
import { barters, crafts, barterInputs, craftInputs } from "@/server/postgres/schema";
import type { PostgresDatabase } from "@/server/postgres/connection";
import type { TarkovDataMode } from "@/types/common";
import type { ItemAcquisitionTree } from "@/lib/price-calculation/acquisition-tree";
import { DatabaseDataIntegrityError } from "./errors";
import type { ItemAmountRef } from "@/types/recipes";

// Correlated aggregates use the recipe/mode primary keys and preserve source order.
// Explicit outer SQL names prevent Drizzle from stripping qualification in single-table selects.
// Selecting these expressions replaces the legacy JSON columns entirely.
export const craftSelection = {
	...getTableColumns(crafts),
	requiredItems: sql<ItemAmountRef[]>`(select coalesce(jsonb_agg(
		jsonb_strip_nulls(jsonb_build_object('itemId', i.item_id, 'count', i.count, 'isTool', i.is_tool, 'functional', i.functional))
		order by i.position), '[]'::jsonb) from ${craftInputs} i
		where i.craft_id = ${sql.raw('"crafts"."id"')} and i.mode = ${sql.raw('"crafts"."mode"')} and i.input_kind = 'item')`,
	requiredQuestItems: sql<ItemAmountRef[]>`(select coalesce(jsonb_agg(
		jsonb_strip_nulls(jsonb_build_object('itemId', i.item_id, 'count', i.count, 'isTool', i.is_tool, 'functional', i.functional))
		order by i.position), '[]'::jsonb) from ${craftInputs} i
		where i.craft_id = ${sql.raw('"crafts"."id"')} and i.mode = ${sql.raw('"crafts"."mode"')} and i.input_kind = 'quest')`,
};
export const barterSelection = {
	...getTableColumns(barters),
	requiredItems: sql<ItemAmountRef[]>`(select coalesce(jsonb_agg(
		jsonb_strip_nulls(jsonb_build_object('itemId', i.item_id, 'count', i.count, 'isTool', i.is_tool, 'minLevel', i.min_level))
		order by i.position), '[]'::jsonb) from ${barterInputs} i
		where i.barter_id = ${sql.raw('"barters"."id"')} and i.mode = ${sql.raw('"barters"."mode"')})`,
};

/** Stored graphs can predate the input columns. Enrich the fresh DTO before caching it. */
export async function hydrateInputConditions(db: PostgresDatabase, mode: TarkovDataMode, tree: ItemAcquisitionTree) {
	const craftById = new Map(tree.crafts.map((recipe) => [recipe.id, recipe]));
	const barterById = new Map(tree.barters.map((recipe) => [recipe.id, recipe]));
	const [craftRows, barterRows] = await Promise.all([
		craftById.size
			? db
					.select()
					.from(craftInputs)
					.where(
						and(
							eq(craftInputs.mode, mode),
							inArray(craftInputs.craftId, [...craftById.keys()]),
							isNotNull(craftInputs.functional),
						),
					)
			: [],
		barterById.size
			? db
					.select()
					.from(barterInputs)
					.where(
						and(
							eq(barterInputs.mode, mode),
							inArray(barterInputs.barterId, [...barterById.keys()]),
							isNotNull(barterInputs.minLevel),
						),
					)
			: [],
	]);
	for (const row of craftRows) {
		const recipe = craftById.get(row.craftId);
		const input = (row.inputKind === "quest" ? recipe?.requiredQuestItems : recipe?.requiredItems)?.[row.position];
		if (input?.itemId !== row.itemId) throw new DatabaseDataIntegrityError(`Mismatched craft input for ${row.craftId}`);
		if (row.functional !== null) input.functional = row.functional;
	}
	for (const row of barterRows) {
		const input = barterById.get(row.barterId)?.requiredItems[row.position];
		if (input?.itemId !== row.itemId)
			throw new DatabaseDataIntegrityError(`Mismatched barter input for ${row.barterId}`);
		if (row.minLevel !== null) input.minLevel = row.minLevel;
	}
}

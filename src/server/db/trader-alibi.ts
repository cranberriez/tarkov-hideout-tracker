import { traderClues } from "../../lib/games/trader-alibi-clues";
import { sql } from "drizzle-orm";
import type { TarkovDataMode } from "@/types/common";
import type { TraderAlibiPageData } from "@/types/contracts";
import { TRADER_ALIBI_TRADER_IDS } from "../../lib/games/trader-alibi";
import { getPostgresDb, type PostgresDatabase } from "../postgres/connection";
import { cachedModeRead } from "./mode-read-cache";

const traderList = sql.join(
	TRADER_ALIBI_TRADER_IDS.map((id) => sql`${id}`),
	sql`, `,
);

/** Quest objectives, barters and cash offers of the Trader Alibi traders in one mode. Malformed rows are skipped. */
export function getTraderAlibiPageData(
	mode: TarkovDataMode,
	database?: PostgresDatabase,
): Promise<TraderAlibiPageData> {
	return database
		? readTraderAlibiPageData(mode, database)
		: cachedModeRead(
				"trader-alibi",
				mode,
				["catalog", "offers"],
				() => readTraderAlibiPageData(mode, getPostgresDb()),
				{
					compress: true,
				},
			);
}

async function readTraderAlibiPageData(mode: TarkovDataMode, database: PostgresDatabase): Promise<TraderAlibiPageData> {
	const [quests, barters, offers] = await Promise.all([
		database.execute(sql`
			select quest_modes.trader_id, quest_modes.objectives
			from quest_modes
			where quest_modes.mode = ${mode} and quest_modes.removed is false and quest_modes.trader_id in (${traderList})`),
		database.execute(sql`
			select barters.trader_id, barters.min_trader_level, barters.offered_item_id, barters.offered_count,
				(select json_agg(json_build_object('itemId', inputs.item_id, 'count', inputs.count) order by inputs.position)
					from barter_inputs inputs where inputs.barter_id = barters.id and inputs.mode = barters.mode) as inputs
			from barters
			where barters.mode = ${mode} and barters.trader_id in (${traderList})`),
		database.execute(sql`
			select item_prices.item_id, offer->>'traderId' as trader_id, offer->>'minTraderLevel' as min_trader_level
			from item_prices cross join jsonb_array_elements(item_prices.trader_purchase_offers) offer
			where item_prices.mode = ${mode} and offer->>'traderId' in (${traderList})`),
	]);
	return traderClues(
		mode,
		quests.rows.map((r) => ({ traderId: r.trader_id, objectives: r.objectives })),
		barters.rows.map((r) => ({
			traderId: r.trader_id,
			minTraderLevel: r.min_trader_level,
			offeredItemId: r.offered_item_id,
			offeredCount: r.offered_count,
			requiredItems: r.inputs,
		})),
		offers.rows.map((r) => ({ traderId: r.trader_id, minTraderLevel: r.min_trader_level, itemId: r.item_id })),
	);
}

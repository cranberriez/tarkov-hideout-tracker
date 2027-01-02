import { usesEuroTraders } from "../../src/lib/cfg/seasons";
import { eq } from "drizzle-orm";
import type { TarkovJsonGameMode } from "../../src/lib/game-mode";
import type { PostgresDatabase } from "../../src/server/postgres/connection";
import { itemModes } from "../../src/server/postgres/schema";
import { getCatalogVersion } from "../../src/server/db/postgres-read";
import { getAllCatalogItems, getQuests, getRecipes, getStations, getTraders } from "../../src/server/db/domain-data";
import { getAllTraderOffers, getCurrentPriceData } from "../../src/server/db/price-data";
import { getMarketPageData } from "../../src/server/db/market-page";

export async function readMarket(db: PostgresDatabase, catalog: Catalog) {
	const { mode, version, items } = catalog;
	const ids = items.map((item) => item.id);
	const prices = await getCurrentPriceData(mode, ids, db);
	const offers = await getAllTraderOffers(mode, db);
	// Raw item_modes may still have historical flea observations during a trader-only season.
	const fleaEnabled = !usesEuroTraders(mode);
	const analytics = fleaEnabled
		? await getMarketPageData(mode, db)
		: { mode, latestRun: null, items: [], invalidCount: 0, error: null };
	if (analytics.error || analytics.invalidCount || analytics.mode !== mode)
		throw new Error(mode + " invalid market overview: " + (analytics.error ?? analytics.invalidCount));
	analytics.items.sort((a, b) => a.id.localeCompare(b.id));
	return {
		mode,
		version,
		fleaEnabled,
		prices: prices.data,
		pricesUpdatedAt: prices.updatedAt || null,
		offers: Object.fromEntries(Object.entries(offers).sort(([a], [b]) => a.localeCompare(b))),
		latestRun: analytics.latestRun,
		analytics: analytics.items,
	};
}

// Explicit database handles bypass all web caches. The caller holds a single read-only snapshot.
export async function readCatalog(db: PostgresDatabase, mode: TarkovJsonGameMode) {
	const version = await getCatalogVersion(mode, db);
	const items = await getAllCatalogItems(mode, db, version);
	const extras = await db
		.select({
			id: itemModes.itemId,
			itemTypes: itemModes.itemTypes,
			defaultPresetId: itemModes.defaultPresetId,
			presetContents: itemModes.presetContents,
		})
		.from(itemModes)
		.where(eq(itemModes.mode, mode))
		.orderBy(itemModes.itemId);
	const catalog = extras.map(({ id, itemTypes, defaultPresetId, presetContents }) => {
		const item = items.data[id];
		if (!item) throw new Error(mode + " absent item " + id);
		return {
			...item,
			...(itemTypes && { itemTypes }),
			...(defaultPresetId && { defaultPresetId }),
			...(presetContents && { presetContents }),
		};
	});
	const stations = await getStations(mode, db, version);
	const traders = await getTraders(mode, db, version);
	const quests = await getQuests(mode, db, version);
	const { crafts, barters } = await getRecipes(mode, db, version);
	return {
		mode,
		version,
		updatedAt: {
			items: items.updatedAt,
			stations: stations.updatedAt,
			traders: traders.updatedAt,
			quests: quests.updatedAt,
			crafts: crafts.updatedAt,
			barters: barters.updatedAt,
		},
		items: catalog,
		stations: stations.data,
		traders: traders.data,
		quests: quests.data,
		crafts: crafts.data,
		barters: barters.data,
	};
}
export type Catalog = Awaited<ReturnType<typeof readCatalog>>;
export type Market = Awaited<ReturnType<typeof readMarket>>;

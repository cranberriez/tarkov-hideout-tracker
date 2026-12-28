import { usesEuroTraders } from "../../lib/cfg/seasons";
import { euroTraderPrice } from "../../lib/utils/market-price";
import type { DataResult, TarkovDataMode } from "@/types/common";
import type { TraderPurchaseOffer } from "@/types/items";
import type { CurrentPrice, PriceHistoryPoint } from "@/types/prices";
import { normalizeTraderSellOffers } from "../../lib/data/traders";
import { deriveEffectivePrice } from "../../lib/utils/price-history";
import { getPostgresDb } from "../postgres/connection";
import type { PostgresDatabase } from "../postgres/connection";
import { itemPrices } from "../postgres/schema";
import { and, eq } from "drizzle-orm";
import { cacheTag, priceRowsMemoKey, tagDrivenRevalidateSeconds } from "./cache-tags";
import { boundedReadCache, canonicalIds, memoizedRead } from "./read-cache";
import { readMarketReferences, readMarketReferencesStrict } from "./market-analytics";

/** Stored recent flea points, or none when any point is malformed or out of order. */
export function readPoints(value: unknown): PriceHistoryPoint[] {
	if (!Array.isArray(value) || value.length > 10) return [];
	const points: PriceHistoryPoint[] = [];
	for (const candidate of value) {
		if (typeof candidate !== "object" || candidate === null) return [];
		const point = candidate as PriceHistoryPoint;
		if (
			!Number.isSafeInteger(point.timestamp) ||
			point.timestamp <= 0 ||
			!Number.isFinite(point.price) ||
			point.price < 0 ||
			!Number.isFinite(point.priceMin) ||
			point.priceMin < 0 ||
			(point.offerCount !== null && (!Number.isInteger(point.offerCount) || point.offerCount < 0)) ||
			(points.length > 0 && points[points.length - 1].timestamp >= point.timestamp)
		)
			return [];
		points.push({
			timestamp: point.timestamp,
			price: point.price,
			priceMin: point.priceMin,
			offerCount: point.offerCount,
		});
	}
	return points;
}

function asFinite(value: unknown): number | null {
	if (value === null || value === undefined) return null;
	const normalized = typeof value === "string" ? Number(value) : value;
	return typeof normalized === "number" && Number.isFinite(normalized) ? normalized : null;
}

function asOffers(value: unknown): TraderPurchaseOffer[] {
	return Array.isArray(value) ? (value as TraderPurchaseOffer[]) : [];
}

/**
 * One item's stored price inputs: everything `getCurrentPriceData` needs and nothing else. Derived values
 * (effective price, stability) are computed per request from `points`, so a cached entry never carries a
 * time-dependent answer.
 */
interface PriceRow {
	base: CurrentPrice;
	points: PriceHistoryPoint[];
	latestPrice: number | null;
	latestPriceMin: number | null;
	latestOfferCount: number | null;
	latestPointAt: number | null;
}
type PriceRows = Record<string, PriceRow>;

/**
 * Per-instance memo of the parsed whole-mode rows. The revalidate route evicts it; the TTL only bounds how
 * long a warm instance can outlive a lost eviction (for example a request landing on another instance).
 */
const PRICE_ROWS_MEMO_MS = 60_000;

/** Every item's price inputs for a mode, with market references attached: one table read, one reference read. */
async function readPriceRows(
	db: PostgresDatabase,
	mode: TarkovDataMode,
	{ strictReferences = true }: { strictReferences?: boolean } = {},
): Promise<PriceRows> {
	const rows = await db
		.select({
			itemId: itemPrices.itemId,
			avg: itemPrices.avg24hPrice,
			catalogAvg: itemPrices.catalogAveragePrice,
			high: itemPrices.high24hPrice,
			catalogHigh: itemPrices.catalogHighPrice,
			low: itemPrices.low24hPrice,
			catalogLow: itemPrices.catalogLowPrice,
			lastLowPrice: itemPrices.lastLowPrice,
			changeLast48hPercent: itemPrices.changeLast48hPercent,
			catalogReferenceUpdatedAt: itemPrices.catalogReferenceUpdatedAt,
			traderSellOffers: itemPrices.traderSellOffers,
			recentPoints: itemPrices.recentPoints,
			latestPrice: itemPrices.latestPrice,
			latestPriceMin: itemPrices.latestPriceMin,
			latestOfferCount: itemPrices.latestOfferCount,
			latestPointAt: itemPrices.latestPointAt,
		})
		.from(itemPrices)
		.where(eq(itemPrices.mode, mode));
	// Strict: this result is stored for 24 h, so a transient error must fail the fill (keeping the previous
	// entry) rather than cache rows without references.
	const references = strictReferences
		? await readMarketReferencesStrict(db, mode)
		: await readMarketReferences(db, mode);
	const result: PriceRows = {};
	for (const row of rows) {
		const base: CurrentPrice = {
			avg24hPrice: asFinite(row.catalogAvg ?? row.avg),
			high24hPrice: asFinite(row.catalogHigh ?? row.high),
			low24hPrice: asFinite(row.catalogLow ?? row.low),
			lastLowPrice: asFinite(row.lastLowPrice),
			lastOfferCount: row.latestOfferCount,
			changeLast48hPercent: asFinite(row.changeLast48hPercent),
			updatedAt: row.catalogReferenceUpdatedAt,
			sellFor: normalizeTraderSellOffers(row.traderSellOffers),
			fleaStability: "reference",
		};
		const reference = references[row.itemId];
		if (reference) base.marketReference = reference;
		result[row.itemId] = {
			base,
			points: readPoints(row.recentPoints),
			latestPrice: row.latestPrice,
			latestPriceMin: row.latestPriceMin,
			latestOfferCount: row.latestOfferCount,
			latestPointAt: row.latestPointAt,
		};
	}
	return result;
}

function currentPriceFrom(row: PriceRow, now: number): CurrentPrice {
	const current: CurrentPrice = { ...row.base };
	if (row.points.length > 0) {
		// Apply the age cutoff on every read: the cached rows are raw inputs, so a stalled refresh
		// can never leave an old sample labeled stable.
		const derived = deriveEffectivePrice(row.points, undefined, now);
		current.price = derived.effectivePrice;
		current.referencePrice = row.latestPrice;
		current.fleaStability = derived.stability;
		current.fleaPriceReasons = derived.reasons;
		current.fleaSampleCount = derived.sampleCount;
		current.lastLowPrice = row.latestPriceMin;
		current.lastOfferCount = row.latestOfferCount;
		current.updatedAt = row.latestPointAt;
	}
	return current;
}

function cachedPriceRows(mode: TarkovDataMode): Promise<PriceRows> {
	return memoizedRead(priceRowsMemoKey(mode), PRICE_ROWS_MEMO_MS, () =>
		boundedReadCache(
			["price-rows", "1", mode],
			() => readPriceRows(getPostgresDb(), mode),
			tagDrivenRevalidateSeconds(),
			{
				compress: true,
				// Rows also carry market references from the analysis pass.
				tags: [cacheTag("prices", mode), cacheTag("analytics", mode)],
			},
		),
	);
}

/**
 * A failed stale refill keeps the previous entry inside Next, so an error only reaches here on a cold miss.
 * Then serve prices without market references, uncached, as before the whole-mode cache, rather than fail
 * the read. A failing price table read still throws.
 */
async function cachedOrDegradedPriceRows(mode: TarkovDataMode): Promise<PriceRows> {
	try {
		return await cachedPriceRows(mode);
	} catch (error) {
		console.warn(`[prices] price-rows-degraded mode=${mode}`, error);
		return readPriceRows(getPostgresDb(), mode, { strictReferences: false });
	}
}

/**
 * Current prices for the requested items, derived per request from one whole-mode cache entry of raw
 * rows. The cache key never depends on the requested IDs. Items with no stored row are omitted.
 */
export async function getCurrentPriceData(
	mode: TarkovDataMode,
	itemIds: readonly string[],
	database?: PostgresDatabase,
): Promise<DataResult<Record<string, CurrentPrice>>> {
	const rows = database ? await readPriceRows(database, mode) : await cachedOrDegradedPriceRows(mode);
	const now = Date.now();
	const euroOnly = usesEuroTraders(mode);
	const data: Record<string, CurrentPrice> = {};
	for (const id of canonicalIds(itemIds)) {
		if (Object.hasOwn(rows, id)) data[id] = euroOnly ? euroTraderPrice(rows[id].base) : currentPriceFrom(rows[id], now);
	}
	const updatedAt = Object.values(data).reduce((latest, price) => Math.max(latest, price.updatedAt ?? 0), 0);
	// Zero is the explicit unknown sentinel here. Do not fabricate a fresh time
	// when no catalog or flea observation has supplied one.
	return { data, updatedAt };
}

export async function getStoredPriceHistoryData(
	mode: TarkovDataMode,
	itemId: string,
	database: PostgresDatabase = getPostgresDb(),
): Promise<DataResult<PriceHistoryPoint[]>> {
	if (usesEuroTraders(mode)) return { data: [], updatedAt: 0 };
	const [row] = await database
		.select({ recentPoints: itemPrices.recentPoints })
		.from(itemPrices)
		.where(and(eq(itemPrices.mode, mode), eq(itemPrices.itemId, itemId)))
		.limit(1);
	const data = readPoints(row?.recentPoints);
	return { data, updatedAt: data.at(-1)?.timestamp ?? 0 };
}

/** Every item's current trader purchase offers for a mode, omitting items without offers. */
export async function getAllTraderOffers(
	mode: TarkovDataMode,
	database: PostgresDatabase = getPostgresDb(),
): Promise<Record<string, TraderPurchaseOffer[]>> {
	const rows = await database
		.select({ itemId: itemPrices.itemId, offers: itemPrices.traderPurchaseOffers })
		.from(itemPrices)
		.where(eq(itemPrices.mode, mode));
	const euroOnly = usesEuroTraders(mode);
	return Object.fromEntries(
		rows.flatMap((row) => {
			const offers = asOffers(row.offers).filter((offer) => !euroOnly || offer.currency === "EUR");
			return offers.length ? [[row.itemId, offers]] : [];
		}),
	);
}

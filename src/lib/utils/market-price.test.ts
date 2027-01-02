import assert from "node:assert/strict";
import test from "node:test";
import type { CurrentPrice } from "@/types/prices";
import {
	euroTraderPrice,
	getFleaPrice,
	describeFleaPrice,
	formatFleaPriceState,
	formatCompactRoubles,
	itemPriceOverlay,
} from "./market-price";

test("compact millions avoid 1000k and trim trailing zeroes", () => {
	assert.equal(formatCompactRoubles(999_499), "999k");
	assert.equal(formatCompactRoubles(999_500), "1M");
	assert.equal(formatCompactRoubles(1_000_000), "1M");
	assert.equal(formatCompactRoubles(1_234_000), "1.23M");
	assert.equal(formatCompactRoubles(12_300_000), "12.3M");
});

test("item overlays only show numeric flea or trader quotes", () => {
	for (const marketPrice of [null, {}, { fleaStability: "unavailable" } as const, euroTraderPrice({})])
		assert.equal(itemPriceOverlay(describeFleaPrice({ marketPrice })), null);
	assert.equal(itemPriceOverlay({ kind: "trader", unitPrice: 3 }), "3 €");
	assert.equal(itemPriceOverlay({ kind: "price", unitPrice: 12500, unstable: false }), "12.5k ₽");
});

const price = (value: Partial<CurrentPrice>) => value as CurrentPrice;

test("price states distinguish loading, failure and absent data", () => {
	assert.deepEqual(describeFleaPrice({ priceLoadState: "pending" }), { kind: "loading" });
	assert.deepEqual(describeFleaPrice({ priceLoadState: "error" }), { kind: "failed" });
	assert.deepEqual(describeFleaPrice({ priceLoadState: "ready", marketPrice: null }), { kind: "missing" });
});

test("an existing price is shown while a refresh is pending", () => {
	const state = describeFleaPrice({ priceLoadState: "pending", marketPrice: price({ price: 1200 }) });
	assert.deepEqual(state, { kind: "price", unitPrice: 1200, unstable: false });
});

test("unavailable flea and missing flea data stay explicit", () => {
	assert.equal(
		formatFleaPriceState(describeFleaPrice({ marketPrice: price({ fleaStability: "unavailable", price: 50 }) })),
		"Flea unavailable",
	);
	assert.equal(formatFleaPriceState(describeFleaPrice({ marketPrice: price({}) })), "No flea");
});

test("totals multiply the unit price and support compact formatting", () => {
	const state = describeFleaPrice({ marketPrice: price({ price: 12_500 }) });
	assert.equal(formatFleaPriceState(state, { count: 2 }), "25,000 ₽");
	assert.equal(formatFleaPriceState(state, { count: 2, compact: true }), "25.0k ₽");
});

test("UNTAR discards stale flea observations and uses native euro buyback quotes", () => {
	const marketPrice = euroTraderPrice({
		price: 999,
		avg24hPrice: 888,
		sellFor: [
			{ traderId: "a", currency: "RUB", price: 400, priceRUB: 400 },
			{ traderId: "b", currency: "EUR", price: 3, priceRUB: 300 },
			{ traderId: "c", currency: "EUR", priceRUB: 1200 },
		],
	});
	assert.equal(getFleaPrice(marketPrice), null);
	assert.equal(marketPrice.avg24hPrice, undefined);
	assert.equal(marketPrice.sellFor?.length, 1);
	assert.equal(formatFleaPriceState(describeFleaPrice({ marketPrice }), { count: 2 }), "6 €");
});

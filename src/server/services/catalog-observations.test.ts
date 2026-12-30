import assert from "node:assert/strict";
import test from "node:test";
import { getCatalogObservations } from "./catalog-observations";
import { fetchTarkovJsonDataset } from "./tarkovJson/client";

test("observations share requests, retain gameplay fields and ignore flea metrics and clocks", async (context) => {
	let price = 100;
	let requests = 0;
	context.mock.method(globalThis, "fetch", async (input) => {
		requests++;
		const key = String(input).split("/").pop()!;
		const sources: Record<string, unknown> = {
			items: {
				items: {
					a: {
						id: "a",
						weight: 1,
						properties: { damage: 40 },
						lastScan: String(price),
						updated: price,
						avg24hPrice: price,
						low24hPrice: price,
						changeLast48h: price,
						lastOfferCount: price,
						buyFromTrader: [{ price: 10, priceRUB: price, trader: "t" }],
					},
				},
			},
			tasks: { tasks: { q: { id: "q", restartable: true } } },
			traders: { t: { id: "t", resetTime: price, levels: [1] } },
			barters: [{ id: "b", restockAmount: 5 }],
			maps: { maps: { m: { id: "m", name: "token", bosses: [{ chance: 0.4 }] } }, goonReports: [price] },
		};
		return Response.json({ data: key.endsWith("_en") ? { token: "Woods" } : sources[key] });
	});
	const [initial] = await Promise.all([getCatalogObservations("pve"), fetchTarkovJsonDataset("items", "pve")]);
	assert.equal(requests, 9);
	price++;
	assert.deepEqual(await getCatalogObservations("pve"), initial);
	assert.deepEqual(initial.maps, [{ id: "m", name: "Woods", bosses: [{ chance: 0.4 }] }]);
	assert.deepEqual(initial.items.a, {
		weight: 1,
		properties: { damage: 40 },
		buyFromTrader: [{ price: 10, trader: "t" }],
	});
});

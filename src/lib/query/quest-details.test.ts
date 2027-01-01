import assert from "node:assert/strict";
import test from "node:test";
import { createQueryClient } from "./client";
import { questProgressQueryOptions } from "./quest-progress";
import { questDetailQueryOptions } from "./quest-details";
import { PartialDataError } from "./request";
import type { FullQuest } from "../../types/quests";

const quest = (id: string): FullQuest => ({
	id,
	name: id,
	normalizedName: id,
	experience: 0,
	trader: { id: "trader", name: "Trader", normalizedName: "trader" },
	taskRequirements: [],
	traderRequirements: [],
	otherRequirements: [],
	objectives: [],
});

test("detail batches fill independent per-quest caches and reuse overlapping selections", async () => {
	const original = globalThis.fetch;
	const client = createQueryClient({ gcTime: Infinity });
	const calls: { mode: string | null; ids: string[] }[] = [];
	try {
		globalThis.fetch = async (input) => {
			const params = new URL(String(input), "http://localhost").searchParams;
			const ids = params.get("ids")!.split(",");
			calls.push({ mode: params.get("mode"), ids });
			return Response.json({
				catalogVersion: "7",
				quests: ids.map(quest),
				items: [],
				requestedQuestIds: ids,
				unresolvedQuestIds: [],
				unresolvedItemIds: [],
				errors: { quests: null, items: null },
				freshness: { questsUpdatedAt: 1, itemsUpdatedAt: 1 },
			});
		};
		await Promise.all(["b", "a"].map((id) => client.fetchQuery(questDetailQueryOptions("regular", id))));
		assert.deepEqual(calls, [{ mode: "regular", ids: ["a", "b"] }]);
		await Promise.all(["b", "c"].map((id) => client.fetchQuery(questDetailQueryOptions("regular", id))));
		assert.deepEqual(calls[1], { mode: "regular", ids: ["c"] });
		await client.fetchQuery(questDetailQueryOptions("pve", "a"));
		assert.deepEqual(calls[2], { mode: "pve", ids: ["a"] });
		assert.equal(client.getQueryData(questDetailQueryOptions("regular", "a").queryKey)?.quest?.id, "a");
		assert.equal(client.getQueryData(questDetailQueryOptions("regular", "a").queryKey)?.catalogVersion, "7");
		assert.equal(client.getQueryCache().getAll().length, 4, "no combination cache entry is stored");
	} finally {
		globalThis.fetch = original;
		client.clear();
	}
});

test("failed item reads retain quest details for retry without marking the cache complete", async () => {
	const original = globalThis.fetch;
	const client = createQueryClient({ gcTime: Infinity });
	try {
		globalThis.fetch = async () =>
			Response.json({
				quests: [quest("a")],
				items: null,
				requestedQuestIds: ["a"],
				unresolvedQuestIds: [],
				unresolvedItemIds: [],
				errors: { quests: null, items: "Items unavailable" },
				freshness: { questsUpdatedAt: 1, itemsUpdatedAt: null },
			});
		const options = questDetailQueryOptions("regular", "a");
		await assert.rejects(client.fetchQuery(options), (error: unknown) => {
			assert.ok(error instanceof PartialDataError);
			assert.equal(error.payload.quest.id, "a");
			assert.equal(error.payload.itemsError, "Items unavailable");
			return true;
		});
		assert.equal(client.getQueryData(options.queryKey), undefined);
	} finally {
		globalThis.fetch = original;
		client.clear();
	}
});

test("without browser storage, drawer reads stay scoped to mode, catalog and root", async () => {
	const client = createQueryClient({ gcTime: Infinity });
	const requests: string[] = [];
	const original = globalThis.fetch;
	try {
		globalThis.fetch = async (input) => {
			const params = new URL(String(input), "http://localhost").searchParams;
			requests.push([params.get("mode"), params.get("version"), params.get("rootId")].join("/"));
			return Response.json({ rootId: "a", catalogVersion: params.get("version"), rows: [{ id: "a" }], error: null });
		};
		for (const mode of ["regular", "pve"] as const) {
			for (const version of ["12", "12", "13"]) {
				await client.fetchQuery(questProgressQueryOptions(mode, "a", null, version));
			}
		}
		assert.deepEqual(requests, ["regular/12/a", "regular/13/a", "pve/12/a", "pve/13/a"]);
		await assert.rejects(client.fetchQuery(questProgressQueryOptions("pve", "b", null, "13")), PartialDataError);
	} finally {
		client.clear();
		globalThis.fetch = original;
	}
});

import test from "node:test";
import assert from "node:assert/strict";
import { createRecipeCalculator, type RecipeCalculatorInput } from "../../../lib/price-calculation";
import { applyRecipeChoices, changeRoute } from "./recipe-route-choices";
import { rankedRecipeRoutes } from "./recipe-routes";
import { applyRowRoutes, ownedIngredient } from "../../profit-pages/utils/ingredient-choices";
import type { CraftRecord } from "@/types/recipes";

function craft(id: string, ingredient: string): CraftRecord {
	return {
		id,
		productItemId: id,
		productCount: 1,
		stationId: "bench",
		level: 1,
		duration: 60,
		gameEditions: [],
		requiredQuestItems: [],
		requiredItems: [{ itemId: ingredient, count: 1 }],
	};
}
const root = craft("output", "fabric");
const fabric = craft("fabric", "vest");
fabric.requiredItems.push({ itemId: "kit", count: 1, isTool: true });
const input: RecipeCalculatorInput = {
	itemsById: Object.fromEntries(
		["output", "fabric", "vest", "kit", "wire"].map((id) => [
			id,
			{
				id,
				name: id,
				normalizedName: id,
				marketPrice: { avg24hPrice: id === "wire" ? 100 : 100_000, sellFor: [{ traderId: "trader", priceRUB: 50 }] },
			},
		]),
	),
	crafts: [root, fabric],
	barters: [
		{
			id: "trade",
			traderId: "trader",
			minTraderLevel: 1,
			offeredCount: 1,
			offeredItemId: "vest",
			requiredItems: [{ itemId: "wire", count: 2 }],
		},
	],
};
const base = createRecipeCalculator(input).evaluateCraft(root);
const vestPath = "0/craft:fabric/0";
const wirePath = vestPath + "/barter:trade/0";

test("edits through a craft and barter propagate to root metrics without modifying calculator results", () => {
	const selected = applyRecipeChoices(base, input, { [wirePath]: "owned" }, false);
	assert.equal(base.cost, 200);
	assert.equal(selected.evaluation.cost, 100);
	assert.equal(selected.evaluation.requiredItems[0].children[0].totalCost, 100);
	assert.equal(selected.evaluation.profit, base.profit! + 100);
	assert.equal(selected.evaluation.profitPerHour, selected.evaluation.profit! * 30);
	const choices = changeRoute({ [wirePath]: "owned", "0/craft:fabric/1": "owned" }, vestPath, "flea:direct");
	assert.equal(choices[wirePath], undefined);
	const edited = applyRecipeChoices(base, input, choices, false);
	assert.equal(edited.evaluation.cost, 100_000);
	assert.equal(edited.evaluation.requiredItems[0].children[0].children.length, 0);
	const tool = edited.evaluation.requiredItems[0].children[1];
	assert.equal(edited.options.get(tool)?.owned, false);
	assert.equal(tool.method, "flea");
});

test("craft row ownership applies only to the selected consumed ingredient and never to tools", () => {
	const recipe = createRecipeCalculator(input).evaluateCraft(fabric);
	assert.equal(ownedIngredient(recipe.requiredItems[1], input), undefined);
	assert.equal(applyRowRoutes(recipe, { 1: "owned" }, input), recipe);
	const edited = applyRowRoutes(recipe, { 0: "owned", 1: "owned" }, input);
	assert.equal(edited.cost, 50);
	assert.equal(edited.requiredItems[0].method, "sell");
	assert.equal(edited.requiredItems[1], recipe.requiredItems[1]);
	assert.equal(recipe.cost, 200);
	assert.equal(applyRowRoutes(recipe, { 0: "flea:direct" }, input).cost, 100_000);
});

test("barter rows start with purchase costs and support local ownership without changing the original", () => {
	const recipe = createRecipeCalculator(input).evaluateBarter(input.barters[0]);
	assert.equal(applyRowRoutes(recipe, {}, input).cost, 200);
	const edited = applyRowRoutes(recipe, { 0: "owned" }, input);
	assert.equal(edited.cost, 100);
	assert.equal(edited.profit, recipe.profit! + 100);
	assert.equal(applyRowRoutes(recipe, { 0: "flea:direct" }, input).cost, 200);
	assert.equal(recipe.cost, 200);
});

test("owned preset matches the calculator, and an individual purchase can replace it", () => {
	const owned = createRecipeCalculator({ ...input, valueOwnedInputs: true }).evaluateCraft(root);
	assert.equal(applyRecipeChoices(base, input, {}, true).evaluation.cost, owned.cost);
	const direct = applyRecipeChoices(base, input, { "0": "flea:direct" }, true).evaluation;
	assert.equal(direct.durationSeconds, 60);
	assert.equal(direct.cost, 100_000);
});

test("a missing owned sale price propagates through every parent", () => {
	const unpriced = {
		...input,
		itemsById: { ...input.itemsById, wire: { id: "wire", name: "wire", normalizedName: "wire" } },
	};
	const edited = applyRecipeChoices(base, unpriced, { [wirePath]: "owned" }, false).evaluation;
	assert.equal(edited.requiredItems[0].totalCost, null);
	assert.equal(edited.cost, null);
	assert.equal(edited.profit, null);
	assert.equal(edited.profitPerHour, null);
});

test("whole-recipe routes rank locked nested sources and apply the same costs", () => {
	const locked = { ...input, stationLevels: { bench: 1 }, traderLoyaltyLevels: { trader: 0 } };
	const evaluation = createRecipeCalculator(locked).evaluateCraft(root);
	const routes = rankedRecipeRoutes(evaluation, locked, 10);
	assert.equal(evaluation.cost, 100_000);
	assert.deepEqual(
		routes.map((r) => r.cost),
		[200, 100_000, 100_000],
	);
	assert.deepEqual(
		routes.map((r) => r.locks.length > 0),
		[true, false, false],
	);
	assert.deepEqual([routes[0].crafted, routes[0].bartered, routes[0].bought], [1, 1, 3]);
	for (const route of routes) {
		const applied = applyRecipeChoices(evaluation, locked, route.choices, false).evaluation;
		assert.equal(applied.profit, route.profit);
		assert.equal(applied.durationSeconds, route.durationSeconds);
		assert.equal(applied.cost, route.cost);
	}
});

test("ranking returns a stable prefix of a large product with independent repeated inputs", () => {
	const many = { ...base, requiredItems: Array(35).fill(base.requiredItems[0]) };
	const page = rankedRecipeRoutes(many, input, 26);
	assert.deepEqual(page.slice(0, 3), rankedRecipeRoutes(many, input, 3));
	assert.equal(page[0].cost, 35 * 200);
	assert.equal(page[25].cost, 34 * 200 + 100_000);
	assert.equal(new Set(page.map((row) => JSON.stringify(row.choices))).size, 26);
});

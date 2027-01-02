import assert from "node:assert/strict";
import test from "node:test";
import type { AcquisitionPlan } from "@/lib/price-calculation";
import { layoutRecipeTree, HEADER_HEIGHT, ROW_HEIGHT, CARD_WIDTH } from "./recipe-tree-layout";

function plan(itemId: string, method: AcquisitionPlan["method"], children: AcquisitionPlan[] = []): AcquisitionPlan {
	return {
		itemId,
		method,
		children,
		quantity: 1,
		batches: 1,
		totalCost: 10,
		theoreticalCost: 10,
		theoreticalMethod: method,
		directBuyCost: null,
		directBuyMethod: null,
		durationSeconds: 0,
		alternatives: [],
	};
}

const recipe = { kind: "craft" as const, id: "workbench", outputItemId: "toolset", cost: 20 };

test("direct purchases and unavailable items stay in the final recipe", () => {
	const requiredItems = [plan("pliers", "trader"), plan("tape", "flea"), plan("fabric", "unavailable")];
	const tree = layoutRecipeTree({ ...recipe, requiredItems });
	assert.equal(tree.cards.length, 1);
	assert.deepEqual(tree.cards[0].rows, requiredItems);
	assert.equal(tree.edges.length, 0);
	assert.equal(tree.width, CARD_WIDTH);
});

test("nested recipes connect at tools-first rows and sibling subtrees never overlap", () => {
	const deep = plan("fabric", "craft", [plan("vest", "barter", [plan("cash", "trader")])]);
	const tool = { ...plan("pliers", "barter", [plan("tape", "flea")]), isTool: true };
	const tree = layoutRecipeTree({ ...recipe, requiredItems: [deep, plan("wire", "flea"), tool] });
	const [root, pliers, fabric, vest] = tree.cards;
	assert.equal(root.x, 0);
	assert.equal(pliers.x, fabric.x);
	assert.ok(vest.x < fabric.x && fabric.x < root.x);
	assert.ok(pliers.y + HEADER_HEIGHT + ROW_HEIGHT < fabric.y);
	assert.deepEqual(
		tree.edges.filter((e) => e.x === 0).map((e) => e.y),
		[0.5, 1.5].map((offset) => root.y + HEADER_HEIGHT + offset * ROW_HEIGHT),
	);
	assert.equal(tree.left, vest.x);
	assert.equal(tree.edges.length, 3);
});

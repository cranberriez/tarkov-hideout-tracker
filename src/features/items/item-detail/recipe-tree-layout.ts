import type { AcquisitionPlan, RecipeEvaluation } from "@/lib/price-calculation";
import { toolsFirst } from "../../../lib/price-calculation/recipe-input";

export const CARD_WIDTH = 288;
export const HEADER_HEIGHT = 68;
export const ROW_HEIGHT = 50;
const COLUMN_STEP = CARD_WIDTH + 68;
const GAP = 24;

type RecipeNode = {
	plan?: AcquisitionPlan;
	itemId: string;
	kind: "craft" | "barter";
	sourceId?: string;
	batches: number;
	cost: number | null;
	inputs: AcquisitionPlan[];
};

function measure(node: RecipeNode): MeasuredTree {
	const rows = toolsFirst(node.inputs).map(({ plan }) => plan);
	const branches: { row: number; tree: MeasuredTree }[] = [];
	rows.forEach((plan, row) => {
		if (plan.method !== "craft" && plan.method !== "barter") return;
		branches.push({
			row,
			tree: measure({
				plan,
				itemId: plan.itemId,
				kind: plan.method,
				sourceId: plan.sourceId,
				batches: plan.batches,
				cost: plan.totalCost,
				inputs: plan.children,
			}),
		});
	});
	const cardHeight = HEADER_HEIGHT + rows.length * ROW_HEIGHT;
	const stackHeight = branches.reduce((sum, { tree }) => sum + tree.height + GAP, 0) - GAP;
	return { node, rows, branches, cardHeight, stackHeight, height: Math.max(cardHeight, stackHeight) };
}

interface MeasuredTree {
	node: RecipeNode;
	rows: AcquisitionPlan[];
	branches: { row: number; tree: MeasuredTree }[];
	cardHeight: number;
	stackHeight: number;
	height: number;
}

// Reserve a disjoint vertical interval for each subtree, in the same order as its input ports.
export function layoutRecipeTree(
	recipe: Pick<RecipeEvaluation, "outputItemId" | "kind" | "id" | "cost" | "requiredItems">,
) {
	const root = measure({
		itemId: recipe.outputItemId,
		kind: recipe.kind,
		sourceId: recipe.id,
		batches: 1,
		cost: recipe.cost,
		inputs: recipe.requiredItems,
	});
	const cards: { x: number; y: number; node: RecipeNode; rows: AcquisitionPlan[] }[] = [];
	const edges: { x: number; y: number; targetY: number; kind: RecipeNode["kind"] }[] = [];
	function place(tree: MeasuredTree, x: number, top: number) {
		const y = top + (tree.height - tree.cardHeight) / 2;
		cards.push({ x, y, node: tree.node, rows: tree.rows });
		let childTop = top + (tree.height - tree.stackHeight) / 2;
		for (const { row, tree: child } of tree.branches) {
			const childY = place(child, x - COLUMN_STEP, childTop);
			edges.push({
				x,
				y: y + HEADER_HEIGHT + (row + 0.5) * ROW_HEIGHT,
				targetY: childY + HEADER_HEIGHT / 2,
				kind: child.node.kind,
			});
			childTop += child.height + GAP;
		}
		return y;
	}
	place(root, 0, 0);
	const left = Math.min(...cards.map((card) => card.x));
	return { cards, edges, left, width: CARD_WIDTH - left, height: root.height, gap: COLUMN_STEP - CARD_WIDTH };
}

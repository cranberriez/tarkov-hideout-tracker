import {
	getRecipeLockReasons,
	ownedInputPlan,
	type AcquisitionPlan,
	type RecipeCalculatorInput,
	type RecipeEvaluation,
} from "../../../lib/price-calculation";
import { acquisitionRouteKey, selectAcquisitionRoute, withRecipeInputs } from "../../profit-pages/utils/recipes";
import { inputAttributes } from "../../../lib/price-calculation/recipe-input";
import { ingredientLockReasons } from "../../profit-pages/utils/lock-summary";

export type RouteChoices = Record<string, string>;
export interface IngredientChoice {
	path: string;
	base: AcquisitionPlan;
	owned: boolean;
	ownedCost: number | null;
}

// Use the original requirement order, independent of the tool-first display sort.
// Include the parent route so an edit cannot leak into a different recipe for the same item.
export function changeRoute(choices: RouteChoices, path: string, key: string): RouteChoices {
	if (choices[path] === key) return choices;
	const next = Object.fromEntries(Object.entries(choices).filter(([id]) => !id.startsWith(path + "/")));
	next[path] = key;
	return next;
}

export function inputTime(plans: AcquisitionPlan[]) {
	return plans.reduce((sum, plan) => sum + (plan.isTool ? 0 : plan.durationSeconds), 0);
}

function updateBranch(
	plan: AcquisitionPlan,
	children: AcquisitionPlan[],
	input: RecipeCalculatorInput,
): AcquisitionPlan {
	const recipe = (plan.method === "craft" ? input.crafts : input.barters).find((record) => record.id === plan.sourceId);
	if (!recipe)
		return {
			...plan,
			children,
			totalCost: null,
			lockReasons: [{ kind: "unavailable", message: "Recipe data unavailable" }],
		};
	const locks = getRecipeLockReasons(recipe, input);
	let totalCost: number | null = 0;
	for (const child of children) {
		if (child.lockReasons?.length) locks.push(...ingredientLockReasons(child));
		else if (child.totalCost === null) locks.push({ kind: "unavailable", message: "Unpriced ingredient" });
		if (child.isTool) continue;
		totalCost = totalCost === null || child.totalCost === null ? null : totalCost + child.totalCost;
	}
	const durationSeconds = plan.durationSeconds - inputTime(plan.children) + inputTime(children);
	return {
		...plan,
		children,
		totalCost,
		durationSeconds,
		lockReasons: locks,
		// The original locked estimate belongs to the unedited branch.
		lockedAlternatives: plan.lockedAlternatives?.filter(
			(route) => acquisitionRouteKey(route) !== acquisitionRouteKey(plan),
		),
	};
}

export function applyRecipeChoices(
	evaluation: RecipeEvaluation,
	input: RecipeCalculatorInput,
	choices: RouteChoices,
	ownedByDefault: boolean,
) {
	const options = new Map<AcquisitionPlan, IngredientChoice>();
	function visit(
		base: AcquisitionPlan,
		path: string,
		defaultOwned: boolean,
	): { plan: AcquisitionPlan; changed: boolean } {
		if (base.method === "empty" || !input.itemsById[base.itemId]) return { plan: base, changed: false };
		const ownedPlan: AcquisitionPlan = base.isTool
			? {
					...base,
					method: "sell" as const,
					sourceId: undefined,
					traderOffer: undefined,
					lockReasons: undefined,
					totalCost: 0,
					durationSeconds: 0,
					children: [],
					alternatives: [],
					lockedAlternatives: undefined,
				}
			: ownedInputPlan({ itemId: base.itemId, count: base.quantity }, input);
		const key = choices[path] ?? (defaultOwned && !base.isTool ? "owned" : acquisitionRouteKey(base));
		const owned = key === "owned";
		let plan = owned
			? {
					...ownedPlan,
					...inputAttributes(base),
				}
			: selectAcquisitionRoute(base, key);
		let changed = plan !== base;
		// The optimizer may share a memoized child between branches. Each occurrence needs its own picker.
		plan = { ...plan };
		if (plan.children.length) {
			const parent = path + "/" + acquisitionRouteKey(plan);
			const visits = plan.children.map((child, index) => visit(child, parent + "/" + index, false));
			const children = visits.map((result) => result.plan);
			if (choices[path] || visits.some((result) => result.changed)) {
				plan = updateBranch(plan, children, input);
				changed = true;
			} else plan.children = children;
		}
		options.set(plan, { path, base, owned, ownedCost: ownedPlan.totalCost });
		return { plan, changed };
	}
	const visits = evaluation.requiredItems.map((plan, index) => visit(plan, String(index), ownedByDefault));
	const requiredItems = visits.map((result) => result.plan);
	return {
		options,
		evaluation: visits.some((result) => result.changed)
			? withRecipeInputs(evaluation, requiredItems)
			: { ...evaluation, requiredItems },
	};
}

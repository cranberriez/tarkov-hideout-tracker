import type { AcquisitionPlan, RecipeEvaluation } from "@/lib/price-calculation";
import { inputAttributes } from "../../../lib/price-calculation/recipe-input";
import { selectAcquisitionRoute, withRecipeInputs } from "./recipes";
import { ownedInputPlan } from "../../../lib/price-calculation/optimizer";

type IngredientPricing = Parameters<typeof ownedInputPlan>[1];

export function ownedIngredient(plan: AcquisitionPlan, pricing: IngredientPricing) {
	if (plan.isTool || plan.method === "empty" || !pricing.itemsById[plan.itemId]) return undefined;
	return {
		...ownedInputPlan({ itemId: plan.itemId, count: plan.quantity }, pricing),
		...inputAttributes(plan),
	};
}

export function applyRowRoutes(
	evaluation: RecipeEvaluation,
	selections: Record<number, string>,
	pricing: IngredientPricing,
) {
	if (!Object.keys(selections).length) return evaluation;
	const requiredItems = evaluation.requiredItems.map((plan, index) => {
		const key = selections[index];
		if (!key) return plan;
		if (key === "owned") return ownedIngredient(plan, pricing) ?? plan;
		return selectAcquisitionRoute(plan, key);
	});
	return requiredItems.some((plan, index) => plan !== evaluation.requiredItems[index])
		? withRecipeInputs(evaluation, requiredItems)
		: evaluation;
}

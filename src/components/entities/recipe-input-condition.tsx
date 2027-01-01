import { inputCondition } from "@/lib/price-calculation/recipe-input";
import type { RecipeInputAttributes } from "@/types/recipes";

export function RecipeInputCondition({ input }: { input?: RecipeInputAttributes }) {
	const label = input && inputCondition(input);
	if (!label) return null;
	return <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-warning">{label}</span>;
}

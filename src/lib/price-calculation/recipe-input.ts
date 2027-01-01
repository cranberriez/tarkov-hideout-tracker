import type { RecipeInputAttributes } from "@/types/recipes";

/** Conditions belong to an input position, never the cached acquisition plan for the item. */
export function inputAttributes({ isTool, minLevel, functional }: RecipeInputAttributes): RecipeInputAttributes {
	return {
		...(isTool ? { isTool } : {}),
		...(minLevel !== undefined ? { minLevel } : {}),
		...(functional !== undefined ? { functional } : {}),
	};
}

// Route choices are keyed by the original requirement index, including duplicate items.
export function toolsFirst<T extends { isTool?: boolean }>(items: readonly T[]) {
	return items
		.map((plan, index) => ({ plan, index }))
		.sort((a, b) => Number(Boolean(b.plan.isTool)) - Number(Boolean(a.plan.isTool)));
}

export function inputCondition({ minLevel, functional }: RecipeInputAttributes) {
	if (minLevel !== undefined) return `Level ${minLevel}+`;
	return functional ? "Functional" : null;
}

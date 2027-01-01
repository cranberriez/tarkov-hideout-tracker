import type { RecipeInputAttributes } from "@/types/recipes";

/** Conditions belong to an input position, never the cached acquisition plan for the item. */
export function inputAttributes({ isTool, minLevel, functional }: RecipeInputAttributes): RecipeInputAttributes {
	return {
		...(isTool ? { isTool } : {}),
		...(minLevel !== undefined ? { minLevel } : {}),
		...(functional !== undefined ? { functional } : {}),
	};
}

export function inputCondition({ minLevel, functional }: RecipeInputAttributes) {
	if (minLevel !== undefined) return `Level ${minLevel}+`;
	return functional ? "Functional" : null;
}

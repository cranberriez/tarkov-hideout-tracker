export type ItemUse = "hideout" | "quests" | "traders" | "crafting";
export type UsageTab = ItemUse | "prices" | "analytics";

export function itemDetailLayout(
	counts: Record<ItemUse, number>,
	errors: Record<ItemUse, string | null | undefined>,
	selected: UsageTab | null,
	charts: boolean,
) {
	const uses = (["hideout", "quests", "traders", "crafting"] as const).filter((key) => counts[key] > 0 || errors[key]);
	const activeTab =
		selected && (selected === "prices" || selected === "analytics" ? charts : uses.includes(selected))
			? selected
			: (uses[0] ?? null);
	const layout =
		uses.length === 0 && !activeTab
			? "compact"
			: uses.length === 1 && counts[uses[0]] <= 3
				? "single"
				: "full";
	return { layout, counts, uses, activeTab };
}

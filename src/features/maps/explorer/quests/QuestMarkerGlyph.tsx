import type { CSSProperties } from "react";
import { QuestObjectiveIcon } from "../../../quests/objectives/QuestObjectiveIcon";

/*
 * Map-only quest colours: mid-bright so white icons stay legible, told apart by hue, and clear of the extract
 * greens, transit amber and hazard reds drawn on the same map. Unlike the theme's chart colours, they carry no
 * status meaning.
 */
const QUEST_COLORS = [
	"var(--map-quest-1)", // blue
	"var(--map-quest-2)", // violet
	"var(--map-quest-3)", // pink
	"var(--map-quest-4)", // teal
	"var(--map-quest-5)", // orange
	"var(--map-quest-6)", // lime
	"var(--map-quest-7)", // magenta
	"var(--map-quest-8)", // cyan
	"var(--map-quest-9)", // dusty rose
	"var(--map-quest-10)", // periwinkle
	"var(--map-quest-11)", // tan
	"var(--map-quest-12)", // olive
];

/** The colour of a quest shown alone. */
export const FIRST_QUEST_COLOR = QUEST_COLORS[0];

/** Quest colour by its place in the drawer list; colours repeat only past twelve quests. */
export function questColors(questIds: readonly string[]) {
	return new Map(questIds.map((id, index) => [id, QUEST_COLORS[index % QUEST_COLORS.length]]));
}

/** A quest objective marker: the objective type's icon on a disc in the quest's colour. */
export function QuestMarkerGlyph({ type, color, className }: { type: string; color: string; className?: string }) {
	return (
		<span
			className={`quest-glyph ${className ?? ""}`}
			style={{ "--quest-color": color } as CSSProperties}
			aria-hidden="true"
		>
			<QuestObjectiveIcon type={type} size={11} className="text-artwork-ink" />
		</span>
	);
}

import { getUntarExtract, type UntarCondition } from "../../../lib/cfg/untar-extracts";
import type { SeasonId } from "@/lib/cfg/seasons";
import { GAME_MODE_CONFIG, type GameMode } from "../../../lib/game-mode";
import type { MapMarker } from "../tarkov-map/markers";
import type { MapItemGet } from "./useMapItems";

const shortItems: Record<string, string> = {
	"6b0c1d4a64f2b83e5e03d3f8": "GPS",
	"5c0126f40db834002a125382": "Red Rebel",
	"5c12688486f77426843c7d32": "Paracord",
	"5e42c81886f7742a01529f57": "#11SR",
};

function wording(condition: UntarCondition, get: MapItemGet): [string, string] {
	switch (condition.kind) {
		case "carry": {
			const name = get(condition.itemId)?.name;
			const short = shortItems[condition.itemId] ?? name ?? "Item required";
			return [short, "Carry " + (name ?? shortItems[condition.itemId] ?? condition.itemId)];
		}
		case "skill": {
			const skill = condition.skill + " " + condition.level;
			return [skill, skill];
		}
		case "delayed":
			return condition.afterMinutes === undefined
				? ["Delayed", "Opens later (time unknown)"]
				: [
						"Opens ~" + condition.afterMinutes + " min in",
						"Opens about " + condition.afterMinutes + " min after raid start",
					];
		case "solo":
			return ["Solo", "Solo only"];
		case "noBackpack":
			return ["No backpack", "No backpack"];
		case "noBodyArmor":
			return ["No body armor", "No body armor"];
		case "notHostileToUntar":
			return ["UNTAR neutral", "Must not be hostile to UNTAR"];
		case "closeDoor":
			return ["Close door", "Close the door"];
		case "boatPresent":
			return ["Boat present", "Boat must be present"];
	}
}

export function hasUntarRules(mode: GameMode, season: SeasonId | null) {
	return GAME_MODE_CONFIG[mode].seasonal && season === "season-2";
}

/** Keep provider rows intact. The label preference never changes hover details. */
export function withExtractRequirements(
	markers: MapMarker[],
	mode: GameMode,
	season: SeasonId | null,
	map: string,
	pmcVisible: boolean,
	showLabels: boolean,
	get: MapItemGet,
): MapMarker[] {
	if (!pmcVisible || !hasUntarRules(mode, season)) return markers;
	return markers.map((marker) => {
		if (!marker.pmcExtractId) return marker;
		const rule = getUntarExtract(mode, season, "pmc", map, marker.pmcExtractId);
		const hints: string[] = [];
		const details: string[] = [];
		for (const condition of rule?.conditions ?? []) {
			const [short, full] = wording(condition, get);
			const uncertain = condition.evidence !== "corroborated";
			hints.push(short + (uncertain ? "?" : ""));
			details.push(full + (uncertain ? " (" + condition.evidence + ")" : ""));
		}
		const shared = marker.groups.includes("scav");
		return {
			...marker,
			hint: showLabels && hints.length ? (shared ? "PMC · " : "") + hints.join(" · ") : undefined,
			details: [...(marker.details ?? []), { label: "UNTAR PMC", value: details.join(" · ") || "Unknown" }],
		};
	});
}

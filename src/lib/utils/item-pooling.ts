import type { ItemRequirement, Station } from "@/types/hideout";

export interface PooledItem {
	id: string;
	count: number;
	firCount: number;
	isTool: boolean;
	isHideout: boolean;
	isQuest: boolean;
}

export interface PoolingOptions {
	stations: Station[];
	stationLevels: Record<string, number>;
	hiddenStations: Record<string, boolean>;
	showHidden: boolean;
	viewMode: "all" | "nextLevel";
	completedRequirements: Record<string, boolean>;
	/** Highest level per station that counts; stations without a cap use every level. */
	goalCaps?: Readonly<Record<string, number>>;
}

export function forEachStationRequirement(
	{ stations, stationLevels, hiddenStations, showHidden, viewMode, completedRequirements, goalCaps }: PoolingOptions,
	onRequirement: (station: Station, level: number, requirement: ItemRequirement) => void,
) {
	stations.forEach((station) => {
		const isHidden = !!hiddenStations[station.id] || !!hiddenStations[station.normalizedName];

		// Skip hidden stations if filter is active
		if (!showHidden && isHidden) {
			return;
		}

		const currentLevel = stationLevels[station.id] ?? 0;
		const cap = goalCaps?.[station.id] ?? Infinity;

		// Determine target levels based on view mode
		const targetLevels = station.levels.filter((levelData) => {
			if (levelData.level > cap) return false;
			if (viewMode === "nextLevel") {
				return levelData.level === currentLevel + 1;
			} else {
				// "all" - return all future levels
				return levelData.level > currentLevel;
			}
		});

		targetLevels.forEach((levelData) => {
			levelData.itemRequirements.forEach((req) => {
				// Skip requirements the user has manually marked as completed
				if (completedRequirements[req.id]) {
					return;
				}
				onRequirement(station, levelData.level, req);
			});
		});
	});
}

export function poolItems(options: PoolingOptions): PooledItem[] {
	const itemMap = new Map<string, PooledItem>();
	forEachStationRequirement(options, (_station, _level, req) => {
		const existing = itemMap.get(req.itemId) ?? {
			id: req.itemId,
			count: 0,
			firCount: 0,
			isTool: false,
			isHideout: true,
			isQuest: false,
		};

		// Checklist totals include each tool requirement.
		itemMap.set(req.itemId, {
			...existing,
			count: existing.count + req.count,
			firCount: existing.firCount + (req.isFir ? req.count : 0),
			isTool: existing.isTool || req.isTool,
		});
	});
	return [...itemMap.values()];
}

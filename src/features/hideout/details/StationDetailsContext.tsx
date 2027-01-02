"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import type { Station } from "@/types/hideout";

/** A specific level, or every level above the saved one. */
export type LevelSelection = number | "remaining";

export interface StationDetailsContextValue {
	mode: TarkovJsonGameMode;
	station: Station;
	/** Every station in the mode (the page's station alone if the list failed); power math reads other stations' bonuses. */
	stations: Station[];
	currentLevel: number;
}

const StationDetailsContext = createContext<StationDetailsContextValue | null>(null);

/** Keep recipes and power panels scoped to the station and mode selected by the route. */
export function StationDetailsProvider({ value, children }: { value: StationDetailsContextValue; children: ReactNode }) {
	return <StationDetailsContext.Provider value={value}>{children}</StationDetailsContext.Provider>;
}

export function useStationDetails(): StationDetailsContextValue {
	const value = useContext(StationDetailsContext);
	if (!value) throw new Error("useStationDetails must be used inside StationDetailsProvider");
	return value;
}

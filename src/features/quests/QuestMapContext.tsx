"use client";

import { createContext } from "react";

export interface QuestMapTarget {
	key: string;
	name: string;
	color?: string;
	locationCount: (objectiveId: string) => number;
	show: (objectiveId: string) => void;
}

export const QuestMapContext = createContext<QuestMapTarget | null>(null);

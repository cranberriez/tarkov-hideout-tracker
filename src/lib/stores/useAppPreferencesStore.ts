import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { APP_PREFERENCES_STORAGE_KEY, isAppTheme, type AppTheme } from "../cfg/app-preferences";

export interface QuestListPreferences {
	density: "compact" | "standard" | "expanded";
	essential: "all" | "hide" | "only";
	groupByMap: boolean;
	groupByTrader: boolean;
	groupByLoyaltyLevel: boolean;
	sidebarLabels: boolean;
	raidLayout: "split" | "hidden" | "full";
	/** Position between the narrowest (0) and widest (1) split pane, saved independently for each view. */
	raidSize: number;
	detailSize: number;
}
const defaults: QuestListPreferences = {
	density: "standard",
	essential: "all",
	groupByMap: false,
	groupByTrader: true,
	groupByLoyaltyLevel: true,
	sidebarLabels: false,
	raidLayout: "split",
	raidSize: 1,
	detailSize: 1,
};
function readQuestList(saved?: QuestListPreferences): QuestListPreferences {
	const result = { ...defaults };
	if (saved?.density === "expanded" || saved?.density === "compact") result.density = saved.density;
	if (saved?.essential === "only" || saved?.essential === "hide") result.essential = saved.essential;
	for (const key of ["groupByMap", "groupByTrader", "groupByLoyaltyLevel", "sidebarLabels"] as const)
		if (typeof saved?.[key] === "boolean") result[key] = saved[key];
	if (saved?.raidLayout === "hidden" || saved?.raidLayout === "full") result.raidLayout = saved.raidLayout;
	for (const key of ["raidSize", "detailSize"] as const) {
		const size = saved?.[key];
		if (typeof size === "number" && size >= 0 && size <= 1) result[key] = size;
	}
	return result;
}

/** Global display preferences; outside profiles, backups and every reset. */
interface AppPreferencesState {
	theme: AppTheme;
	hoverCards: boolean;
	questSplitView: boolean;
	questList: QuestListPreferences;
	setQuestList: (patch: Partial<QuestListPreferences>) => void;
	setQuestSplitView: (split: boolean) => void;
	/** Set once a scan reaches the uploader's Sort step; hides the first-run tutorial. */
	uploaderIntroSeen: boolean;
	setTheme: (theme: AppTheme) => void;
	setHoverCards: (hoverCards: boolean) => void;
	markUploaderIntroSeen: () => void;
}

export const useAppPreferencesStore = create<AppPreferencesState>()(
	persist(
		(set) => ({
			theme: "default",
			hoverCards: true,
			questSplitView: true,
			questList: defaults,
			setQuestList: (patch) => set((state) => ({ questList: { ...state.questList, ...patch } })),
			setQuestSplitView: (questSplitView) => set({ questSplitView }),
			uploaderIntroSeen: false,
			setTheme: (theme) => set({ theme }),
			setHoverCards: (hoverCards) => set({ hoverCards }),
			markUploaderIntroSeen: () => set({ uploaderIntroSeen: true }),
		}),
		{
			name: APP_PREFERENCES_STORAGE_KEY,
			version: 1,
			storage: createJSONStorage(() => localStorage),
			partialize: ({ theme, hoverCards, uploaderIntroSeen, questSplitView, questList }) => ({
				theme,
				hoverCards,
				uploaderIntroSeen,
				questSplitView,
				questList,
			}),
			merge: (persisted, current) => {
				const saved = (persisted ?? {}) as Partial<AppPreferencesState>;
				return {
					...current,
					questList: readQuestList(saved.questList),
					theme: isAppTheme(saved.theme) ? saved.theme : current.theme,
					hoverCards: typeof saved.hoverCards === "boolean" ? saved.hoverCards : current.hoverCards,
					questSplitView: typeof saved.questSplitView === "boolean" ? saved.questSplitView : current.questSplitView,
					uploaderIntroSeen: saved.uploaderIntroSeen === true,
				};
			},
		},
	),
);

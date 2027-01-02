"use client";

import {
	createContext,
	Suspense,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { modeHref, questViewPath } from "@/lib/entity-routes";
import { useParams, usePathname } from "next/navigation";
import { SearchParamListener } from "@/components/core/SearchParamListener";
import { useMapAccess } from "./QuestMapAccess";
import { useModeRoute } from "@/lib/useModeRoute";
import { decodeRouteParam } from "@/lib/utils/route-param";
import {
	QUEST_VIEW_PARAM,
	QUEST_VIEWS,
	RAID_MAPS_ENABLED,
	questTabs,
	questTabFromPath,
	pushQuestUrl,
	type QuestTab,
	questsHref,
	questHref as buildQuestHref,
	selectedQuestIdFromPath,
	type QuestView,
} from "../quest-routes";
import { useShallow } from "zustand/react/shallow";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";
import { visibleForSeason } from "./quest-hub";
import { GAME_MODE_CONFIG } from "@/lib/game-mode";
import type { QuestDataIndex } from "../quest-data-index";
import { useUserStore, type QuestSortMode, type QuestWorkspaceLockedFilterSettings } from "@/lib/stores/useUserStore";
import {
	getAvailableObjectiveCategories,
	type QuestObjectiveCategory,
	type QuestWorkspaceStatus,
	type QuestWorkspaceStatusInfo,
} from "./quest-workspace-utils";
import { buildQuestBranchLines, type QuestBranchLine } from "./quest-branch-graph";
import { selectWorkspaceQuests } from "./quest-workspace-selector";
import { STORY_CHAPTERS, STORY_DECISIONS } from "@/lib/data/story";
import type { StoryEndingId } from "@/types/story";
import { useStoryProgress } from "@/features/story/useStoryProgress";
import { useUserStoreHydrated } from "@/lib/query/game-data";
import {
	buildStoryQuestRequirements,
	buildStoryQuestFailures,
	questRequiresSelectedEnding,
} from "@/features/story/story-quest-requirements";

export const storyQuestRequirements = buildStoryQuestRequirements(STORY_CHAPTERS);
export const storyQuestFailures = buildStoryQuestFailures(STORY_CHAPTERS);

export type QuestWorkspaceMode = "details" | Extract<QuestView, "board" | "visualizer">;
export type QuestListMode = "quests" | "history" | "maps" | "events" | "lines";
export type QuestFilterSection = "traders" | "maps" | "status" | "filters" | "sort" | null;

interface QuestWorkspaceContextValue {
	quests: QuestWorkspaceQuest[];
	targetEnding: StoryEndingId | null;
	endingQuestIds: ReadonlySet<string>;
	questDataIndex: QuestDataIndex;
	questsById: Map<string, QuestWorkspaceQuest>;
	filteredQuests: QuestWorkspaceQuest[];
	traders: QuestWorkspaceQuest["trader"][];
	maps: QuestDataIndex["maps"];
	mapAccess: ReturnType<typeof useMapAccess>;
	objectiveCategories: QuestObjectiveCategory[];
	statusByQuestId: Map<string, QuestWorkspaceStatusInfo>;
	branchLines: QuestBranchLine[];
	branchLinesByQuestId: Map<string, QuestBranchLine[]>;
	selectedQuestId: string | null;
	/** The quest the routed page segment rendered on the server; may differ after in-place selection. */
	routedQuestId: string | null;
	selectedTraderIds: Set<string>;
	filterByTraderRequirements: boolean;
	selectedMapKeys: Set<string>;
	selectedStatuses: Set<QuestWorkspaceStatus>;
	lockedFilters: QuestWorkspaceLockedFilterSettings;
	upcomingLockedQuestIds: Set<string>;
	selectedObjectiveCategories: Set<QuestObjectiveCategory>;
	showHiddenQuests: boolean;
	showPinnedOnly: boolean;
	pinnedQuests: Record<string, boolean>;
	groupByMap: boolean;
	setGroupByMap: (enabled: boolean) => void;
	groupByTrader: boolean;
	groupByLoyaltyLevel: boolean;
	sortMode: QuestSortMode;
	openFilter: QuestFilterSection;
	searchQuery: string;
	mode: QuestWorkspaceMode;
	listMode: QuestListMode;
	highlightedQuestId: string | null;
	visualizerLineId: string | null;
	visualizerFocusQuestId: string | null;
	/** Navigates to the quest route (or the index for `null`); the route is the selection source. */
	setSelectedQuestId: (questId: string | null) => void;
	questHref: (questId: string) => string;
	indexHref: string;
	origin: QuestTab;
	/** Marks a workspace-initiated link so the route change keeps the current visualizer mode. */
	markInternalSelection: (questId: string | null) => void;
	/** True once for a selection started inside the workspace; false for Back/Forward and external links. */
	consumeInternalSelection: (questId: string | null) => boolean;
	toggleTrader: (traderId: string) => void;
	clearTraders: () => void;
	setFilterByTraderRequirements: (enabled: boolean) => void;
	toggleMap: (mapKey: string) => void;
	clearMaps: () => void;
	toggleStatus: (status: QuestWorkspaceStatus) => void;
	setLockedFilters: (filters: Partial<QuestWorkspaceLockedFilterSettings>) => void;
	toggleObjectiveCategory: (category: QuestObjectiveCategory) => void;
	clearObjectiveCategories: () => void;
	setShowHiddenQuests: (enabled: boolean) => void;
	setShowPinnedOnly: (enabled: boolean) => void;
	setGroupByTrader: (enabled: boolean) => void;
	setGroupByLoyaltyLevel: (enabled: boolean) => void;
	setSortMode: (mode: QuestSortMode) => void;
	setOpenFilter: (section: QuestFilterSection) => void;
	setSearchQuery: (query: string) => void;
	setMode: (mode: QuestWorkspaceMode) => void;
	setListMode: (mode: QuestListMode) => void;
	retainQuestAfterCompletion: (questId: string) => void;
	setHighlightedQuestId: (questId: string | null) => void;
	openQuestVisualizer: (lineId: string, focusQuestId?: string | null) => void;
	showQuestVisualizerIndex: () => void;
}

const QuestWorkspaceContext = createContext<QuestWorkspaceContextValue | null>(null);

// Selection is passed to rows as a boolean. Keep the URL and pane state out of their subscription.
type QuestRowData = Pick<
	QuestWorkspaceContextValue,
	| "questsById"
	| "statusByQuestId"
	| "upcomingLockedQuestIds"
	| "questHref"
	| "markInternalSelection"
	| "retainQuestAfterCompletion"
	| "targetEnding"
	| "endingQuestIds"
>;
const QuestRowContext = createContext<QuestRowData | null>(null);

export function useQuestRowData() {
	const data = useContext(QuestRowContext);
	if (!data) throw new Error("Quest rows must be inside QuestWorkspaceProvider");
	return data;
}

function toggleSetValue<T>(current: Set<T>, value: T) {
	const next = new Set(current);
	if (next.has(value)) next.delete(value);
	else next.add(value);
	return next;
}

export function QuestWorkspaceProvider({
	quests: catalog,
	questDataIndex,
	devQuery = null,
	children,
}: {
	quests: QuestWorkspaceQuest[];
	questDataIndex: QuestDataIndex;
	devQuery?: string | null;
	children: ReactNode;
}) {
	const gameMode = useUserStore((state) => state.gameMode);
	const hydrated = useUserStoreHydrated();
	const [storyProgress] = useStoryProgress(gameMode);
	const targetEnding = hydrated ? storyProgress.targetEnding : null;
	const endingQuestIds = useMemo(
		() =>
			new Set(
				targetEnding
					? [...storyQuestRequirements]
							.filter(([, requirements]) => questRequiresSelectedEnding(requirements, storyProgress, STORY_DECISIONS))
							.map(([questId]) => questId)
					: [],
			),
		[targetEnding, storyProgress],
	);
	const [viewParam, setViewParam] = useState<string | null>(null);
	const { mode: routeMode } = useModeRoute();
	const season = useUserStore((state) => (GAME_MODE_CONFIG[routeMode].seasonal ? state.selectedSeasonId : null));
	const mapAccess = useMapAccess([routeMode, season].join(":"));
	const quests = useMemo(
		() => (season ? catalog.filter((q) => visibleForSeason(q, season)) : catalog),
		[catalog, season],
	);
	// The URL selects the quest; in-workspace selection only pushes history, so the routed
	// page segment (`routedQuestId`) can lag behind it. See QuestWorkspace's detail outlet.
	const pathname = usePathname();
	const selectedQuestId = selectedQuestIdFromPath(pathname);
	const tab = questTabFromPath(pathname) ?? "quests";
	const requestedTab =
		selectedQuestId && hydrated ? (questTabs.find((t) => t === window.history.state?.questOrigin) ?? "quests") : tab;
	const origin = requestedTab === "maps" && !RAID_MAPS_ENABLED ? "quests" : requestedTab;
	const params = useParams<{ questId?: string }>();
	const routedQuestId = params?.questId ? decodeRouteParam(params.questId) : null;
	const internalSelection = useRef<{ questId: string | null } | null>(null);
	const [openFilter, setOpenFilter] = useState<QuestFilterSection>(null);
	const [searchQuery, setSearchQuery] = useState("");
	const [overlay, setOverlay] = useState<"visualizer" | "history" | null>(null);
	const [lastPath, setLastPath] = useState(pathname);
	if (lastPath !== pathname) {
		setLastPath(pathname);
		if (tab !== "quests" || selectedQuestId) setOverlay(null);
		if (tab !== "quests" || selectedQuestId) setOpenFilter(null);
	}
	const mode: QuestWorkspaceMode = origin === "board" ? "board" : overlay === "visualizer" ? "visualizer" : "details";
	const listMode: QuestListMode = overlay === "history" ? "history" : origin === "board" ? "quests" : origin;
	const setMode = useCallback(
		(next: QuestWorkspaceMode) => {
			if (next === "board") pushQuestUrl(modeHref(routeMode, questViewPath("board")));
			setOverlay(next === "visualizer" ? "visualizer" : null);
		},
		[routeMode],
	);
	function setListMode(next: QuestListMode) {
		if (next === "history") {
			pushQuestUrl(questsHref(routeMode));
			setOverlay("history");
			return;
		}
		setOverlay(null);
		pushQuestUrl(modeHref(routeMode, questViewPath(next)));
	}
	const { groupByMap, groupByTrader, groupByLoyaltyLevel } = useAppPreferencesStore((s) => s.questList);
	const setQuestList = useAppPreferencesStore((s) => s.setQuestList);
	const [retainedCompletedQuestIds, setRetainedCompletedQuestIds] = useState<Set<string>>(() => new Set());
	const [highlightedQuestId, setHighlightedQuestId] = useState<string | null>(null);
	const [visualizerLineId, setVisualizerLineId] = useState<string | null>(null);
	const [visualizerFocusQuestId, setVisualizerFocusQuestId] = useState<string | null>(null);
	const store = useUserStore(
		useShallow((state) => ({
			playerLevel: state.playerLevel,
			prestigeLevel: state.prestigeLevel,
			faction: state.questFaction,
			traderLoyaltyLevels: state.questTraderLoyaltyLevels,
			fenceReputation: state.questFenceReputation,
			extraTaskCounts: state.extraTaskCounts,
			completedQuests: state.completedQuests,
			failedQuests: state.failedQuests,
			hiddenQuests: state.ignoredQuests,
			pinnedQuests: state.pinnedQuests,
			showPinnedOnly: state.questShowPinnedOnly,
			setShowPinnedOnly: state.setQuestShowPinnedOnly,
			showHiddenQuests: state.questShowIgnored,
			selectedTraderIds: state.questWorkspaceSelectedTraders,
			filterByTraderRequirements: state.questWorkspaceFilterByTraderRequirements,
			selectedMapKeys: state.questWorkspaceSelectedMaps,
			selectedStatuses: state.questWorkspaceSelectedStatuses,
			lockedFilters: state.questWorkspaceLockedFilters,
			selectedObjectiveCategories: state.questWorkspaceSelectedObjectiveCategories,
			sortMode: state.questSortMode,
			setSelectedTraderIds: state.setQuestWorkspaceSelectedTraders,
			setFilterByTraderRequirements: state.setQuestWorkspaceFilterByTraderRequirements,
			setSelectedMapKeys: state.setQuestWorkspaceSelectedMaps,
			setSelectedStatuses: state.setQuestWorkspaceSelectedStatuses,
			setLockedFilters: state.setQuestWorkspaceLockedFilters,
			setSelectedObjectiveCategories: state.setQuestWorkspaceSelectedObjectiveCategories,
			setShowHiddenQuests: state.setQuestShowIgnored,
			setSortMode: state.setQuestSortMode,
		})),
	);
	const profile = useMemo(
		() => ({
			playerLevel: store.playerLevel,
			prestigeLevel: store.prestigeLevel,
			faction: store.faction,
			traderLoyaltyLevels: store.traderLoyaltyLevels,
			fenceReputation: store.fenceReputation,
			extraTaskCounts: store.extraTaskCounts,
			completedQuests: store.completedQuests,
			failedQuests: store.failedQuests,
		}),
		[
			store.playerLevel,
			store.prestigeLevel,
			store.faction,
			store.traderLoyaltyLevels,
			store.fenceReputation,
			store.extraTaskCounts,
			store.completedQuests,
			store.failedQuests,
		],
	);
	const selectedTraderIds = useMemo(() => new Set(store.selectedTraderIds), [store.selectedTraderIds]);
	const selectedMapKeys = useMemo(() => new Set(store.selectedMapKeys), [store.selectedMapKeys]);
	const selectedStatuses = useMemo(() => new Set(store.selectedStatuses), [store.selectedStatuses]);
	const selectedObjectiveCategories = useMemo(
		() => new Set(store.selectedObjectiveCategories),
		[store.selectedObjectiveCategories],
	);
	const filterByTraderRequirements = store.filterByTraderRequirements;
	const previousCompletedQuests = useRef(profile.completedQuests);

	const { questsById, maps } = questDataIndex;
	const traders = questDataIndex.traders;
	const objectiveCategories = useMemo(() => getAvailableObjectiveCategories(quests), [quests]);
	const branchLines = useMemo(() => buildQuestBranchLines(quests), [quests]);
	const branchLinesByQuestId = useMemo(() => {
		const result = new Map<string, QuestBranchLine[]>();
		for (const line of branchLines) {
			for (const node of line.nodes) {
				result.set(node.quest.id, [...(result.get(node.quest.id) ?? []), line]);
			}
		}
		return result;
	}, [branchLines]);
	const onlyActiveSelected = selectedStatuses.size === 1 && selectedStatuses.has("active");
	const selection = useMemo(
		() =>
			selectWorkspaceQuests(catalog, questsById, profile, {
				selectedTraderIds,
				filterByTraderRequirements,
				selectedMapKeys,
				blockedMapKeys: mapAccess.blocked,
				selectedStatuses,
				lockedFilters: store.lockedFilters,
				selectedObjectiveCategories,
				hiddenQuests: store.hiddenQuests,
				showHiddenQuests: store.showHiddenQuests,
				pinnedQuests: store.pinnedQuests,
				showPinnedOnly: store.showPinnedOnly,
				retainedCompletedQuestIds,
				searchQuery,
			}),
		[
			filterByTraderRequirements,
			profile,
			catalog,
			questsById,
			retainedCompletedQuestIds,
			searchQuery,
			mapAccess.blocked,
			selectedMapKeys,
			selectedObjectiveCategories,
			selectedStatuses,
			selectedTraderIds,
			store.hiddenQuests,
			store.lockedFilters,
			store.showHiddenQuests,
			store.pinnedQuests,
			store.showPinnedOnly,
		],
	);
	const { statusByQuestId, upcomingLockedQuestIds } = selection;
	const filteredQuests = useMemo(
		() =>
			selection.filteredQuestIds.flatMap((questId) => {
				const q = questsById.get(questId);
				return q && visibleForSeason(q, season) ? [q] : [];
			}),
		[questsById, selection.filteredQuestIds, season],
	);

	useEffect(() => {
		const previous = previousCompletedQuests.current;
		previousCompletedQuests.current = profile.completedQuests;
		if (!onlyActiveSelected) return;

		const newlyCompleted = quests
			.filter((quest) => !previous[quest.id] && profile.completedQuests[quest.id])
			.map((quest) => quest.id);
		if (newlyCompleted.length === 0) return;

		setRetainedCompletedQuestIds((current) => new Set([...current, ...newlyCompleted]));
	}, [onlyActiveSelected, profile.completedQuests, quests]);

	const clearRetainedCompletedQuests = () => setRetainedCompletedQuestIds(new Set());
	const retainQuestAfterCompletion = useCallback(
		(questId: string) => {
			if (!onlyActiveSelected) return;
			setRetainedCompletedQuestIds((current) => new Set(current).add(questId));
		},
		[onlyActiveSelected],
	);

	const questHref = useCallback(
		(questId: string) => buildQuestHref(routeMode, questId, devQuery),
		[routeMode, devQuery],
	);
	const indexHref =
		origin !== "quests"
			? modeHref(routeMode, questViewPath(origin))
			: devQuery
				? `${questsHref(routeMode)}?q=${encodeURIComponent(devQuery)}`
				: questsHref(routeMode);
	const markInternalSelection = useCallback((questId: string | null) => {
		internalSelection.current = { questId };
	}, []);
	const rowData = useMemo(
		() => ({
			questsById,
			statusByQuestId,
			upcomingLockedQuestIds,
			questHref,
			markInternalSelection,
			retainQuestAfterCompletion,
			targetEnding,
			endingQuestIds,
		}),
		[
			questsById,
			statusByQuestId,
			upcomingLockedQuestIds,
			questHref,
			markInternalSelection,
			retainQuestAfterCompletion,
			targetEnding,
			endingQuestIds,
		],
	);
	const consumeInternalSelection = useCallback((questId: string | null) => {
		const pending = internalSelection.current;
		internalSelection.current = null;
		return pending !== null && pending.questId === questId;
	}, []);
	const setSelectedQuestId = (questId: string | null) => {
		if (questId === selectedQuestId) return;
		markInternalSelection(questId);
		// Native history (synced by Next) selects without a server render; the outlet loads details.
		pushQuestUrl(questId ? questHref(questId) : indexHref);
	};

	const openQuestVisualizer = (lineId: string, focusQuestId: string | null = null) => {
		setVisualizerLineId(lineId);
		setVisualizerFocusQuestId(focusQuestId);
		setMode("visualizer");
	};

	const showQuestVisualizerIndex = () => {
		setVisualizerLineId(null);
		setVisualizerFocusQuestId(null);
		setMode("visualizer");
	};

	// Normalize old bookmarks after Next installs its native history integration.
	const requestedView = hydrated ? viewParam : null;
	useEffect(() => {
		if (!requestedView) return;
		const timeout = setTimeout(() => {
			const url = new URL(window.location.href);
			if (url.searchParams.get(QUEST_VIEW_PARAM) !== requestedView) return;
			const view = QUEST_VIEWS.find((v) => v === requestedView);
			if (view && !selectedQuestIdFromPath(url.pathname)) url.pathname = modeHref(routeMode, questViewPath(view));
			url.searchParams.delete(QUEST_VIEW_PARAM);
			window.history.replaceState(null, "", url);
		});
		return () => clearTimeout(timeout);
	}, [routeMode, requestedView]);

	return (
		<QuestWorkspaceContext.Provider
			value={{
				targetEnding,
				endingQuestIds,
				quests,
				questDataIndex,
				questsById,
				filteredQuests,
				traders,
				maps,
				mapAccess,
				objectiveCategories,
				statusByQuestId,
				branchLines,
				branchLinesByQuestId,
				selectedQuestId,
				routedQuestId,
				selectedTraderIds,
				filterByTraderRequirements,
				selectedMapKeys,
				selectedStatuses,
				lockedFilters: store.lockedFilters,
				upcomingLockedQuestIds,
				selectedObjectiveCategories,
				showHiddenQuests: store.showHiddenQuests,
				pinnedQuests: store.pinnedQuests,
				showPinnedOnly: store.showPinnedOnly,
				groupByMap,
				setGroupByMap: (groupByMap: boolean) => setQuestList({ groupByMap }),
				groupByTrader,
				groupByLoyaltyLevel,
				sortMode: store.sortMode,
				openFilter,
				searchQuery,
				mode,
				listMode,
				highlightedQuestId,
				visualizerLineId,
				visualizerFocusQuestId,
				setSelectedQuestId,
				questHref,
				indexHref,
				origin,
				markInternalSelection,
				consumeInternalSelection,
				toggleTrader: (id) => {
					clearRetainedCompletedQuests();
					store.setSelectedTraderIds([...toggleSetValue(selectedTraderIds, id)]);
				},

				clearTraders: () => {
					clearRetainedCompletedQuests();
					store.setSelectedTraderIds([]);
				},
				setFilterByTraderRequirements: (enabled) => {
					clearRetainedCompletedQuests();
					store.setFilterByTraderRequirements(enabled);
				},
				toggleMap: (key) => {
					clearRetainedCompletedQuests();
					store.setSelectedMapKeys([...toggleSetValue(selectedMapKeys, key)]);
				},
				clearMaps: () => {
					clearRetainedCompletedQuests();
					store.setSelectedMapKeys([]);
				},
				toggleStatus: (status) => {
					clearRetainedCompletedQuests();
					store.setSelectedStatuses([...toggleSetValue(selectedStatuses, status)]);
				},
				setLockedFilters: store.setLockedFilters,
				toggleObjectiveCategory: (category) => {
					clearRetainedCompletedQuests();
					store.setSelectedObjectiveCategories([...toggleSetValue(selectedObjectiveCategories, category)]);
				},
				clearObjectiveCategories: () => {
					clearRetainedCompletedQuests();
					store.setSelectedObjectiveCategories([]);
				},
				setShowHiddenQuests: (enabled) => {
					clearRetainedCompletedQuests();
					store.setShowHiddenQuests(enabled);
				},
				setGroupByTrader: (groupByTrader: boolean) => setQuestList({ groupByTrader }),
				setShowPinnedOnly: (enabled) => {
					store.setShowPinnedOnly(enabled);
					if (listMode !== "maps") setListMode("quests");
					setOpenFilter(null);
				},
				setGroupByLoyaltyLevel: (groupByLoyaltyLevel: boolean) => setQuestList({ groupByLoyaltyLevel }),
				setSortMode: store.setSortMode,
				setOpenFilter,
				setSearchQuery: (query) => {
					clearRetainedCompletedQuests();
					setSearchQuery(query);
				},
				setMode,
				setListMode,
				retainQuestAfterCompletion,
				setHighlightedQuestId,
				openQuestVisualizer,
				showQuestVisualizerIndex,
			}}
		>
			{/* `?view=` is read in its own boundary so quest routes keep their prerendered content. */}
			{(selectedQuestId || questTabFromPath(pathname)) && (
				<Suspense fallback={null}>
					<SearchParamListener name={QUEST_VIEW_PARAM} onChange={setViewParam} />
				</Suspense>
			)}
			<QuestRowContext.Provider value={rowData}>{children}</QuestRowContext.Provider>
		</QuestWorkspaceContext.Provider>
	);
}

export function useOptionalQuestWorkspace() {
	return useContext(QuestWorkspaceContext);
}

export function useQuestWorkspace() {
	const context = useContext(QuestWorkspaceContext);
	if (!context) throw new Error("useQuestWorkspace must be used within QuestWorkspaceProvider");
	return context;
}

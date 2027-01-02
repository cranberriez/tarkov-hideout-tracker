"use client";

import "./map-explorer.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { MAP_VISIBILITY_PRESETS, type MapExplorerMapKey, type MapVisibilityPresetKey } from "@/lib/cfg/map-explorer";
import { toTarkovJsonGameMode, type TarkovJsonGameMode } from "@/lib/game-mode";
import { useGameDataEnabled } from "@/lib/query/game-data";
import { gameDataKey } from "@/lib/query/scope";
import { fetchJson, ResponseValidationError } from "@/lib/query/request";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";
import { useUserStore } from "@/lib/stores/useUserStore";
import { useUIStore } from "@/lib/stores/useUIStore";
import { standardItemImageUrl } from "@/lib/utils/item-images";
import {
	artStyleOf,
	baseFloor,
	buildMarkers,
	countMarkers,
	defaultFilters,
	documentLocations,
	floorAt,
	floorById,
	floorOf,
	floorsOf,
	groupOn,
	isVisible,
	layersFor,
	MapAssetsContext,
	mapName,
	resolveMap,
	TarkovMap,
	webAssets,
	withDefaults,
	type FloorSelection,
	type GameMapData,
	type Lookups,
	type MapAssets,
	type MapMarker,
	type TarkovMapHandle,
} from "../tarkov-map";
import { CoinIcon, CrosshairIcon, LayersIcon, MinusIcon, PlusIcon, SplitIcon, TerrainIcon } from "./icons";
import { hasUntarRules, withExtractRequirements } from "./extract-requirements";
import { MapLayersPanel } from "./MapLayersPanel";
import { QuestPreview } from "./quests/QuestPreview";
import { MapMarkerCard } from "./MapMarkerCard";
import { MapFloorPanel, MapSwitcher } from "./MapPanels";
import { bestLooseItems, looseItemIds, useMapItems } from "./useMapItems";
import { useMapExplorerPreferences } from "./useMapExplorerPreferences";
import { SELF_TRACK, useSyncedPlayer } from "./useSyncedPlayer";
import { presetFilters } from "./visibility-presets";
import { QuestDrawerHost } from "../../quests/GlobalQuestDrawer";
import { openQuest } from "../../quests/quest-routes";
import type { QuestFocus } from "./quests/MapQuestDrawer";
import { CATEGORY_TYPES, explorerPreset, questLayerFor, QUEST_LAYER } from "./quests/quest-map-markers";
import { QuestMarkerGlyph, questColors } from "./quests/QuestMarkerGlyph";
import { separateQuestMarkers } from "./quests/map-objectives";
import { useMapQuests } from "./quests/useMapQuests";

type MapExplorerData = { map: GameMapData; lookups: Lookups };

function mapExplorerQueryOptions(mode: TarkovJsonGameMode, mapKey: string) {
	return queryOptions({
		queryKey: gameDataKey(mode, "map-explorer", mapKey),
		queryFn: async ({ signal }) => {
			const payload = await fetchJson<Partial<MapExplorerData>>(
				`/api/maps/explorer/${encodeURIComponent(mapKey)}?mode=${mode}`,
				{ signal },
			);
			if (!payload.map || typeof payload.map.normalizedName !== "string" || !payload.lookups) {
				throw new ResponseValidationError("Map data is invalid");
			}
			return payload as MapExplorerData;
		},
		staleTime: 60 * 60 * 1000,
		gcTime: 24 * 60 * 60 * 1000,
		retry: false,
	});
}

/** Item art at 512px: transparent and square, unlike the `icon` variant whose baked-in background frame is off-centre for non-square items. */
const explorerAssets: MapAssets = { ...webAssets, item: (id) => standardItemImageUrl(id, "512") };

const MapQuestDrawer = lazy(() => import("./quests/MapQuestDrawer"));

/** Legend rows of the quest layer show the objective type's icon on a neutral disc. */
const legendGlyph = (layer: string, group: string) =>
	layer === QUEST_LAYER ? (
		<QuestMarkerGlyph type={CATEGORY_TYPES[group as keyof typeof CATEGORY_TYPES] ?? "other"} color="var(--map-text)" />
	) : undefined;

/**
 * Full-screen interactive map (ported from tarkov-mappinator's map page, without raid tracking): vector art or tiles
 * by floor, tarkov.dev markers under a tiered filter with saved settings, and marker detail cards.
 */
export function MapExplorer({
	openQuests = false,
	mapKey,
	initialPreset,
}: {
	mapKey: MapExplorerMapKey;
	openQuests?: boolean;
	initialPreset: MapVisibilityPresetKey | null;
}) {
	const gameMode = useUserStore((state) => state.gameMode);
	const mode = toTarkovJsonGameMode(gameMode);
	const season = useUserStore((state) => state.selectedSeasonId);
	const profileScope = useProfileStorageScope(gameMode);
	const enabled = useGameDataEnabled(mode);
	const query = useQuery({ ...mapExplorerQueryOptions(mode, mapKey), enabled });
	const data = query.data;

	useEffect(() => {
		document.body.classList.add("map-explorer-active");
		return () => document.body.classList.remove("map-explorer-active");
	}, []);

	const preferences = useMapExplorerPreferences();
	const setPreferences = preferences.set;
	const calibration = resolveMap(mapKey);
	const map = useRef<TarkovMapHandle>(null);
	// Vector art by default; tiles when chosen or when the map has no vector art.
	const style = artStyleOf(calibration, preferences.art);
	const split = preferences.split && style !== null;

	const documents = useMemo(() => documentLocations(mapKey), [mapKey]);
	const [questFocus, setQuestFocus] = useState<QuestFocus>(null);
	const [questPanel, setQuestPanel] = useState<"quests" | "kills" | null>(openQuests ? "quests" : null);
	const drawerOpen = questPanel !== null;
	const [anyMap, setAnyMap] = useState(false);
	const quests = useMapQuests(mode, mapKey, drawerOpen, anyMap || questPanel === "kills");
	const mapMarkers = useMemo(
		() => (data ? buildMarkers(data.map, data.lookups, explorerPreset, documents) : []),
		[data, documents],
	);
	const overlay = useMemo(() => [...quests.markers, ...mapMarkers], [quests.markers, mapMarkers]);
	const priced = useMemo(
		() => (preferences.valuableLoot ? looseItemIds(overlay) : []),
		[preferences.valuableLoot, overlay],
	);
	const items = useMapItems(mode, priced);
	const lootIcons = useMemo(
		() => (preferences.valuableLoot ? bestLooseItems(overlay, items.get) : undefined),
		[preferences.valuableLoot, overlay, items.get],
	);

	const counts = useMemo(() => countMarkers(overlay), [overlay]);
	const layerDefs = useMemo(
		() => questLayerFor(layersFor(overlay, data?.map.looseCategories, explorerPreset), overlay),
		[overlay, data],
	);
	const defaults = useMemo(() => defaultFilters("unknown", explorerPreset), []);
	const [linkPreset, setLinkPreset] = useState(initialPreset);
	const filters = useMemo<typeof defaults>(() => {
		const preset = MAP_VISIBILITY_PRESETS.find((candidate) => candidate.key === linkPreset);
		const layers = preset
			? presetFilters(preset, layerDefs)
			: withDefaults(preferences.filters ?? undefined, "unknown", explorerPreset);
		// Old saved preferences may still turn off cross-floor quest markers.
		return { ...layers, [QUEST_LAYER]: { ...layers[QUEST_LAYER], allFloors: true } };
	}, [linkPreset, layerDefs, preferences.filters]);
	const setFilters = useCallback(
		(next: typeof filters) => {
			setLinkPreset(null);
			setPreferences({ filters: next });
		},
		[setPreferences],
	);
	const pmcVisible = groupOn(filters.extracts, "pmc", "extracts", explorerPreset);
	const annotated = useMemo(
		() =>
			withExtractRequirements(
				mapMarkers,
				gameMode,
				season,
				mapKey,
				pmcVisible,
				preferences.extractRequirements,
				items.get,
			),
		[mapMarkers, gameMode, season, mapKey, pmcVisible, preferences.extractRequirements, items.get],
	);
	const overlayById = useMemo(
		() => new Map([...quests.markers, ...annotated].map((marker) => [marker.id, marker])),
		[quests.markers, annotated],
	);
	const [pinned, setPinned] = useState<string | null>(null);
	const forcedQuest = questFocus?.questId ?? overlayById.get(pinned ?? "")?.quest?.questId;
	const shownOverlay = useMemo(() => {
		const visible = (marker: MapMarker) => isVisible(marker, filters, explorerPreset);
		const objectives = quests.markers.filter(
			(marker) => (forcedQuest && marker.quest?.questId === forcedQuest) || visible(marker),
		);
		return [...(split ? objectives : separateQuestMarkers(objectives)), ...annotated.filter(visible)];
	}, [quests.markers, annotated, filters, forcedQuest, split]);

	// Legacy links temporarily override visibility without replacing remembered layers.
	useEffect(() => {
		if (!initialPreset || !data) return;
		const url = new URL(window.location.href);
		url.searchParams.delete("preset");
		window.history.replaceState(window.history.state, "", url);
	}, [data, initialPreset]);

	// Hovering previews a marker's card; clicking pins it until closed (X, Escape, clicking it again) or another is clicked.
	const [hovered, setHovered] = useState<string | null>(null);
	// A hovered Battle Pass document keeps its preview until another marker is hovered or clicked, or it is closed.
	const [stickyDoc, setStickyDoc] = useState<string | null>(null);
	const [shownData, setShownData] = useState(data);
	if (shownData !== data) {
		setShownData(data);
		setHovered(null);
		setPinned(null);
		setStickyDoc(null);
	}
	const hoverMarker = (id: string | null) => {
		setHovered(id);
		if (id) setStickyDoc(overlayById.get(id)?.document ? id : null);
	};
	const closeCard = () => {
		setPinned(null);
		setHovered(null);
		setStickyDoc(null);
	};
	const stickyShown = !pinned && !hovered && !!overlayById.get(stickyDoc ?? "");
	useEffect(() => {
		if (!pinned && !stickyShown) return;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !event.defaultPrevented && !useUIStore.getState().questCascadeRequest) {
				closeCard();
				setQuestFocus(null);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [pinned, stickyShown]);
	const hoverTarget = overlayById.get(hovered ?? "");
	const pinTarget = overlayById.get(pinned ?? "");
	if (pinned && !pinTarget) setPinned(null);
	const cardMarker = hoverTarget?.quest
		? hoverTarget
		: pinTarget?.quest
			? hoverTarget
			: (pinTarget ?? hoverTarget ?? overlayById.get(stickyDoc ?? ""));

	const previewMarker = questFocus
		? questFocus.objectiveId
			? quests.markers.find(
					(m) => m.quest?.questId === questFocus.questId && m.quest.objectiveId === questFocus.objectiveId,
				)
			: undefined
		: cardMarker?.quest
			? cardMarker
			: undefined;
	const previewId = questFocus?.questId ?? previewMarker?.quest?.questId;
	const previewQuest = previewId
		? (quests.detailsById.get(previewId) ??
			quests.active.find((q) => q.id === previewId) ??
			quests.any.find((q) => q.id === previewId))
		: null;

	// Nav and full screen (like F11) controls; the nav's hidden flag is shared with the quest workspace.
	const navHidden = useUIStore((state) => state.isMainNavHidden);
	const setNavHidden = useUIStore((state) => state.setMainNavHidden);
	useEffect(() => () => setNavHidden(false), [setNavHidden]);
	const [fullscreen, setFullscreen] = useState(false);
	useEffect(() => {
		const sync = () => setFullscreen(!!document.fullscreenElement);
		sync();
		document.addEventListener("fullscreenchange", sync);
		return () => document.removeEventListener("fullscreenchange", sync);
	}, []);
	const toggleFullscreen = () => {
		if (document.fullscreenElement) void document.exitFullscreen();
		else void document.documentElement.requestFullscreen().catch(() => {});
	};

	// Quest drawer: a quest hovered there dims every other quest's markers (an objective, every other objective);
	// a quest marker hovered on the map marks its row; clicking either opens that quest's details.
	const focusQuest = questFocus?.questId;
	const focusObjective = questFocus?.objectiveId;
	const dimmed = useMemo(() => {
		if (!focusQuest) return undefined;
		return new Set(
			overlay
				.filter(
					(marker) =>
						marker.layer === QUEST_LAYER &&
						(marker.quest?.questId !== focusQuest ||
							(focusObjective !== undefined && marker.quest.objectiveId !== focusObjective)),
				)
				.map((marker) => marker.id),
		);
	}, [overlay, focusQuest, focusObjective]);
	const hoveredQuest = hovered ? (overlayById.get(hovered)?.quest?.questId ?? null) : null;
	const selectQuest = (id: string) => {
		// Keep the floor chosen through a row's objective when inspecting that quest.
		if (pinTarget?.quest?.questId !== id) setPinned(null);
		setHovered(null);
		setStickyDoc(null);
		openQuest(gameMode, id);
		setQuestFocus(null);
	};
	const tapMarker = (id: string) => {
		const quest = overlayById.get(id)?.quest;
		if (quest) {
			selectQuest(quest.questId);
			return;
		}
		setStickyDoc(null);
		setPinned(pinned === id ? null : id);
	};
	// Showing an objective pins its marker (switching to its floor) and pans to it; again, to its next location.
	const focusSpots = (spots: MapMarker[]) => {
		if (!spots.length) return;
		const current = spots.findIndex((marker) => marker.id === pinned);
		const next = spots[(current + 1) % spots.length];
		setQuestFocus(null);
		setPinned(next.id);
		setFollow(false);
		if (window.matchMedia("(max-width: 940px)").matches) setQuestPanel(null);
		map.current?.panToWorld(next.position);
	};
	const colors = useMemo(
		() => questColors([...quests.active, ...quests.any].map((quest) => quest.id)),
		[quests.active, quests.any],
	);
	const markerGlyph = useCallback(
		(marker: MapMarker) =>
			marker.quest ? (
				<QuestMarkerGlyph type={marker.quest.type} color={colors.get(marker.quest.questId) ?? "var(--me-faint)"} />
			) : undefined,
		[colors],
	);

	// Synced player (Mappinator): shown on its raid map; following centres on it and picks its floor.
	const synced = useSyncedPlayer(mapKey);
	const newestPosition = synced.players?.find((track) => track.id === SELF_TRACK)?.positions.at(-1);
	const [follow, setFollow] = useState(false);
	const following = follow && synced.active;

	// Floors: the followed player's, else the chosen floor, or all floors (null). A pinned marker shows its own floor until unpinned.
	const floors = useMemo(() => (calibration?.layers.length ? floorsOf(calibration) : []), [calibration]);
	const [chosenFloor, setChosenFloor] = useState<FloorSelection>(() =>
		calibration?.key === "icebreaker" ? baseFloor(calibration).id : null,
	);
	const followedFloor = calibration && floors.length && newestPosition ? floorAt(calibration, newestPosition).id : null;
	const pinFloor = pinTarget && calibration && floors.length ? floorOf(calibration, pinTarget).id : undefined;
	const shownFloor = calibration ? floorById(calibration, pinFloor ?? (following ? followedFloor : chosenFloor)) : null;
	const floor: FloorSelection = shownFloor?.id ?? null;
	/** Picking a floor takes over from following and from a pinned marker's floor; while split, it goes to the floor's column. */
	const chooseFloor = (id: FloorSelection) => {
		setPinned(null);
		setFollow(false);
		if (split) map.current?.focusFloor(id);
		else setChosenFloor(id);
	};
	/** Turning follow off by hand goes back to all floors. */
	const toggleFollow = () => {
		if (following) setChosenFloor(null);
		setFollow(!following);
	};
	/** Panning stops following but keeps the floor it was showing. */
	const onUserPan = () => {
		if (!following) return;
		setChosenFloor(followedFloor);
		setFollow(false);
	};

	const label = mapName(mapKey) ?? mapKey;
	const loading = enabled && query.isPending;

	return (
		<MapAssetsContext.Provider value={explorerAssets}>
			<main className="map-explorer" aria-label={`${label} map`}>
				<TarkovMap
					ref={map}
					map={calibration}
					art={preferences.art}
					floor={floor}
					split={split}
					players={synced.players}
					follow={following ? SELF_TRACK : null}
					onUserPan={onUserPan}
					markers={shownOverlay}
					filters={filters}
					preset={explorerPreset}
					lootIcons={lootIcons}
					selected={pinned}
					dimmed={dimmed}
					markerGlyph={markerGlyph}
					onMarkerHover={hoverMarker}
					onMarkerTap={tapMarker}
				/>
				{(loading || query.isError) && (
					<div className="map-status" role="status">
						<div>
							{query.isError ? (
								<>
									<span>{query.error.message || "Map data could not be loaded"}</span>
									<button type="button" onClick={() => void query.refetch()}>
										Retry
									</button>
								</>
							) : (
								<span>Loading map markers…</span>
							)}
						</div>
					</div>
				)}

				<div className="map-left">
					<MapLayersPanel
						layers={layerDefs}
						filters={filters}
						defaults={defaults}
						counts={counts}
						open={preferences.layersOpen && !drawerOpen}
						onOpen={(layersOpen) => {
							setQuestPanel(null);
							setQuestFocus(null);
							setPreferences({ layersOpen });
						}}
						onChange={setFilters}
						extractRequirements={hasUntarRules(gameMode, season) ? preferences.extractRequirements : undefined}
						onExtractRequirements={(extractRequirements) => setPreferences({ extractRequirements })}
						collapsed={preferences.collapsed}
						onCollapse={(collapsed) => setPreferences({ collapsed })}
						questPanel={questPanel}
						onQuests={(panel) => {
							setQuestPanel(questPanel === panel ? null : panel);
							setQuestFocus(null);
							if (preferences.layersOpen) setPreferences({ layersOpen: false });
						}}
						questCount={quests.active.length}
						preset={explorerPreset}
						groupGlyph={legendGlyph}
					>
						{drawerOpen && (
							<Suspense fallback={<p className="p-3">Loading quests…</p>}>
								<MapQuestDrawer
									mapKey={mapKey}
									mapLabel={label}
									quests={
										questPanel === "kills" ? [...quests.active, ...quests.any] : anyMap ? quests.any : quests.active
									}
									killsOnly={questPanel === "kills"}
									anyMap={anyMap}
									onScope={setAnyMap}
									localCount={quests.active.length}
									anyCount={quests.any.length}
									detailsById={quests.detailsById}
									colors={colors}
									catalog={quests.catalog}
									devQuery={quests.devQuery}
									markers={quests.markers}
									onShowObjective={focusSpots}
									onSelect={selectQuest}
									highlighted={hoveredQuest}
									onHover={setQuestFocus}
									onClose={() => {
										setQuestPanel(null);
										setQuestFocus(null);
									}}
									pending={quests.pending}
									error={quests.error}
									onRetry={quests.retry}
								/>
							</Suspense>
						)}
					</MapLayersPanel>
					<div className="map-left-bottom">
						{floors.length > 0 && (
							<MapFloorPanel
								floors={floors.map((option) => ({ key: option.id, label: option.name }))}
								current={split ? null : floor}
								open={preferences.floorsOpen}
								onOpen={(floorsOpen) => setPreferences({ floorsOpen })}
								onSelect={chooseFloor}
							/>
						)}
						<div className="map-tools">
							{synced.active && (
								<button
									type="button"
									className={`icon-button ${following ? "active" : ""}`}
									aria-pressed={following}
									title={newestPosition ? "Follow newest position" : "Follow newest position (none on this map yet)"}
									onClick={toggleFollow}
								>
									<CrosshairIcon />
								</button>
							)}
							<button
								type="button"
								className={`icon-button ${preferences.floorsOpen && floors.length ? "active" : ""}`}
								aria-pressed={preferences.floorsOpen}
								disabled={!floors.length}
								title={
									floors.length ? (preferences.floorsOpen ? "Hide floors" : "Show floors") : "This map has one floor"
								}
								onClick={() => setPreferences({ floorsOpen: !preferences.floorsOpen })}
							>
								<LayersIcon />
							</button>
							<button
								type="button"
								className={`icon-button ${split ? "active" : ""}`}
								aria-pressed={split}
								disabled={style === null || floors.length === 0}
								title={floors.length === 0 ? "This map has one floor" : split ? "Stack floors" : "Split floors apart"}
								onClick={() => setPreferences({ split: !preferences.split })}
							>
								<SplitIcon />
							</button>
							<button
								type="button"
								className={`icon-button ${style === "tiles" ? "active" : ""}`}
								aria-pressed={style === "tiles"}
								disabled={!(calibration?.svg && calibration.tilePath)}
								title={
									!(calibration?.svg && calibration.tilePath)
										? "Only one map style for this map"
										: style === "tiles"
											? "Show vector map"
											: "Show detailed tiles"
								}
								onClick={() => setPreferences({ art: style === "tiles" ? "svg" : "tiles" })}
							>
								<TerrainIcon />
							</button>
							<button
								type="button"
								className={`icon-button ${preferences.valuableLoot ? "active" : ""}`}
								aria-pressed={preferences.valuableLoot}
								title={
									preferences.valuableLoot
										? "Show loose loot as dots"
										: "Show each loose loot spot's most valuable item (loads prices)"
								}
								onClick={() => setPreferences({ valuableLoot: !preferences.valuableLoot })}
							>
								<CoinIcon />
							</button>
							<button type="button" className="icon-button" title="Zoom in" onClick={() => map.current?.zoomBy(1.5)}>
								<PlusIcon />
							</button>
							<button
								type="button"
								className="icon-button"
								title="Zoom out"
								onClick={() => map.current?.zoomBy(1 / 1.5)}
							>
								<MinusIcon />
							</button>
						</div>
					</div>
				</div>

				{previewQuest ? (
					<QuestPreview
						key={(questFocus ? "row:" : "marker:") + previewQuest.id}
						quest={previewQuest}
						mapKey={mapKey}
						items={quests.items}
						color={colors.get(previewQuest.id) ?? "var(--me-faint)"}
						objectiveId={questFocus?.objectiveId ?? previewMarker?.quest?.objectiveId}
						objectiveType={questFocus?.objectiveType}
						anchor={questFocus?.anchor}
						tags={previewMarker?.tags}
						floorName={
							previewMarker && calibration && floors.length
								? floorAt(calibration, previewMarker.position).name
								: undefined
						}
					/>
				) : (
					cardMarker && (
						<MapMarkerCard
							marker={cardMarker}
							filters={filters}
							preset={explorerPreset}
							glyph={markerGlyph(cardMarker)}
							get={items.get}
							pinned={pinTarget === cardMarker || stickyShown}
							onClose={closeCard}
							floorName={calibration && floors.length ? floorAt(calibration, cardMarker.position).name : undefined}
						/>
					)
				)}

				<MapSwitcher
					current={mapKey}
					label={label}
					floor={shownFloor && !shownFloor.base ? shownFloor.name : undefined}
					navHidden={navHidden}
					onToggleNav={() => setNavHidden(!navHidden)}
					fullscreen={fullscreen}
					onToggleFullscreen={toggleFullscreen}
				/>
			</main>
			<QuestDrawerHost
				key={profileScope}
				mapForQuest={(id) => {
					const locations = (objectiveId: string) =>
						quests.markers.filter((marker) => marker.quest?.questId === id && marker.quest.objectiveId === objectiveId);
					return {
						key: mapKey,
						name: label,
						color: colors.get(id),
						locationCount: (objectiveId) => locations(objectiveId).length,
						show: (objectiveId) => focusSpots(locations(objectiveId)),
					};
				}}
			/>
		</MapAssetsContext.Provider>
	);
}

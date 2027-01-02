"use client";

/* eslint-disable @next/next/no-img-element -- quest and trader art come from tarkov.dev at fixed sizes */
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { QuestListItem } from "../../../quests/workspace/QuestListItem";
import { QuestTraderFilters } from "../../../quests/workspace/QuestFilterBar";
import { QuestWorkspaceProvider } from "../../../quests/workspace/QuestWorkspaceContext";
import { questMatchesSearch } from "../../../quests/workspace/quest-workspace-selector";
import { compareQuestTradersByOrder } from "@/lib/cfg/questTraderOrder";
import { useUserStore } from "@/lib/stores/useUserStore";
import type { FullQuest, FullQuestObjective, QuestObjectiveShootType, QuestSummary } from "@/types/quests";
import {
	getAvailableObjectiveCategories,
	getQuestObjectiveCategories,
	OBJECTIVE_CATEGORY_SHORT_LABELS,
	type QuestObjectiveCategory,
} from "../../../quests/workspace/quest-workspace-utils";
import { QuestObjectiveTypeTag } from "../../../quests/workspace/QuestObjectiveTypeTag";
import type { MapMarker } from "../../tarkov-map";
import { getCombinedMapKey } from "../../../quests/quest-map-match";
import { QuestActionsProvider } from "../../../quests/QuestActionsContext";
import { buildQuestDataIndex } from "../../../quests/quest-data-index";
import { CATEGORY_TYPES } from "./quest-map-markers";
import { QuestMarkerGlyph } from "./QuestMarkerGlyph";

export type QuestFocus = { questId: string; objectiveId?: string } | null;

export default function MapQuestDrawer({
	anyMap,
	onScope,
	localCount,
	anyCount,
	catalog,
	devQuery,
	onShowObjective,
	markers,
	mapKey,
	mapLabel,
	quests,
	detailsById,
	colors,

	highlighted,
	onSelect,
	onHover,
	onClose,
	pending,
	error,
	onRetry,
}: {
	mapKey: string;
	mapLabel: string;
	quests: readonly QuestSummary[];
	detailsById: ReadonlyMap<string, FullQuest>;
	colors: ReadonlyMap<string, string>;
	anyMap: boolean;
	onScope: (any: boolean) => void;
	localCount: number;
	anyCount: number;
	catalog: QuestSummary[];
	devQuery: string | null;
	markers: readonly MapMarker[];
	onShowObjective: ShowObjective;
	highlighted: string | null;
	onSelect: (questId: string) => void;
	onHover: (focus: QuestFocus) => void;
	onClose: () => void;
	pending: boolean;
	error: string | null;
	onRetry: () => void;
}) {
	const [category, onCategory] = useState<QuestObjectiveCategory | null>(null);
	const [traderIds, setTraderIds] = useState(new Set<string>());
	const [search, setSearch] = useState("");
	const dataIndex = useMemo(() => buildQuestDataIndex(catalog), [catalog]);
	const traders = useMemo(() => [...new Map(quests.map((q) => [q.trader.id, q.trader])).values()], [quests]);
	const currentTraders = useMemo(
		() => new Set(traders.filter((t) => traderIds.has(t.id)).map((t) => t.id)),
		[traderIds, traders],
	);
	const categories = useMemo(() => getAvailableObjectiveCategories([...quests]), [quests]);
	const shownCategory = category && categories.includes(category) ? category : null;
	const shown = useMemo(
		() =>
			quests.filter(
				(q) =>
					(!currentTraders.size || currentTraders.has(q.trader.id)) &&
					questMatchesSearch(q, search.trim().toLowerCase()) &&
					(!shownCategory || getQuestObjectiveCategories(q).has(shownCategory)),
			),
		[quests, currentTraders, shownCategory, search],
	);
	const groups = useMemo(() => {
		const byTrader = new Map<string, QuestSummary[]>();
		for (const quest of shown) byTrader.set(quest.trader.id, [...(byTrader.get(quest.trader.id) ?? []), quest]);
		return [...byTrader.values()].sort((a, b) => compareQuestTradersByOrder(a[0].trader.name, b[0].trader.name));
	}, [shown]);

	const rows = useRef(new Map<string, HTMLElement>());
	useEffect(() => {
		if (highlighted) rows.current.get(highlighted)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
	}, [highlighted]);

	return (
		<aside id="map-quest-drawer" className="quest-sidebar @container" aria-label="Active quests">
			<header className="quest-drawer-head">
				<button type="button" className="panel-toggle min-w-0" aria-pressed={!anyMap} onClick={() => onScope(false)}>
					<span className="truncate">{mapLabel}</span> {localCount}
				</button>
				<button type="button" className="panel-toggle shrink-0" aria-pressed={anyMap} onClick={() => onScope(true)}>
					Any map {anyCount}
				</button>
				<span className="ml-auto shrink-0 text-xs text-muted-foreground" aria-live="polite">
					{shown.length !== quests.length && `${shown.length} of ${quests.length}`}
				</span>
				<button type="button" className="icon-button" title="Close quests" onClick={onClose}>
					<X size={15} />
				</button>
			</header>
			<div className="flex min-h-0 flex-1 border-t border-highlight/10">
				<div className="shrink-0 overflow-y-auto border-r border-highlight/10">
					<QuestTraderFilters
						expanded={false}
						traders={traders}
						selectedTraderIds={currentTraders}
						clearTraders={() => setTraderIds(new Set())}
						toggleTrader={(id) => {
							const next = new Set(currentTraders);
							if (next.has(id)) next.delete(id);
							else next.add(id);
							setTraderIds(next);
						}}
					/>
				</div>
				<div className="flex min-w-0 flex-1 flex-col">
					<input
						type="search"
						aria-label="Search quests"
						placeholder="Search quests"
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="m-2 rounded-md bg-highlight/5 px-3 py-2 text-sm"
					/>
					{categories.length > 1 && (
						<div className="quest-filters" role="group" aria-label="Objective type">
							{categories.map((option) => (
								<button
									type="button"
									key={option}
									className={`quest-filter ${shownCategory === option ? "active" : ""}`}
									aria-pressed={shownCategory === option}
									onClick={() => onCategory(shownCategory === option ? null : option)}
								>
									<QuestObjectiveTypeTag category={option} />
								</button>
							))}
						</div>
					)}
					<div className="quest-drawer-body" onMouseLeave={() => onHover(null)}>
						{error && (
							<div className="quest-drawer-note" role="alert">
								<span>{error}</span>
								<button type="button" onClick={onRetry}>
									Retry
								</button>
							</div>
						)}
						{pending && quests.length === 0 && (
							<p className="quest-drawer-note" role="status">
								Loading quests…
							</p>
						)}
						{!pending && !error && quests.length === 0 && (
							<p className="quest-drawer-note">
								{anyMap ? "No active any-map quests." : "No active quests on this map."}
							</p>
						)}
						{quests.length > 0 && shown.length === 0 && (
							<p className="quest-drawer-note">No quests match these filters.</p>
						)}
						{shownCategory === "eliminate" && (
							<KillSummary
								mapKey={mapKey}
								quests={shown}
								detailsById={detailsById}
								colors={colors}
								onSelect={onSelect}
								onHover={onHover}
							/>
						)}
						<QuestActionsProvider questDataIndex={dataIndex} itemById={{}}>
							<QuestWorkspaceProvider quests={catalog} questDataIndex={dataIndex} devQuery={devQuery}>
								{groups.map((group) => (
									<section key={group[0].trader.id} className="quest-trader">
										<h3 className="quest-trader-head">
											{group[0].trader.imageLink && <img src={group[0].trader.imageLink} alt="" />}
											<span>{group[0].trader.name}</span>
											<span className="quest-trader-count">{group.length}</span>
										</h3>
										{group.map((quest) => {
											const color = colors.get(quest.id) ?? "var(--me-faint)";
											const spots = markers.filter((marker) => marker.quest?.questId === quest.id);
											return (
												<div
													key={quest.id}
													ref={(el) => {
														if (el) rows.current.set(quest.id, el);
														else rows.current.delete(quest.id);
													}}
													onMouseEnter={() => onHover({ questId: quest.id })}
													onMouseLeave={() => onHover(null)}
												>
													<QuestListItem
														questId={quest.id}
														selected={false}
														highlighted={highlighted === quest.id}
														compact
														groupedTrader
														keepMode={false}
														includeElementId={false}
														actions={
															<ObjectiveHints quest={quest} spots={spots} color={color} onShow={onShowObjective} />
														}
													/>
												</div>
											);
										})}
									</section>
								))}
							</QuestWorkspaceProvider>
						</QuestActionsProvider>
					</div>
				</div>
			</div>
		</aside>
	);
}

type ShowObjective = (questId: string, category: QuestObjectiveCategory) => void;

function ObjectiveHints({
	quest,
	spots,
	color,
	onShow,
}: {
	quest: QuestSummary;
	spots: MapMarker[];
	color: string;
	onShow: ShowObjective;
}) {
	return (
		<div className="flex max-w-24 shrink-0 flex-wrap justify-end gap-1">
			{[...getQuestObjectiveCategories(quest)].map((category) => {
				const spot = spots.find((marker) => marker.groups.includes(category));
				const label = OBJECTIVE_CATEGORY_SHORT_LABELS[category];
				const glyph = <QuestMarkerGlyph type={spot?.quest?.type ?? CATEGORY_TYPES[category]} color={color} />;
				return spot ? (
					<button
						key={category}
						className="relative z-10 cursor-pointer rounded-full"
						type="button"
						title={`Show ${label} locations`}
						aria-label={`Show ${label} on map for ${quest.name}`}
						onClick={() => onShow(quest.id, category)}
					>
						{glyph}
					</button>
				) : (
					<span key={category} role="img" aria-label={label} title={label}>
						{glyph}
					</span>
				);
			})}
		</div>
	);
}

/** Whether an objective counts here: no map restriction, or this map among its maps. */
function objectiveOnMap(objective: FullQuestObjective, mapKey: string) {
	const key = getCombinedMapKey(mapKey);
	return (
		!objective.maps?.length ||
		objective.maps.some((map) => [map.normalizedName, map.name].some((value) => getCombinedMapKey(value) === key))
	);
}

function targetOf(objective: QuestObjectiveShootType) {
	return objective.targetNames?.length ? objective.targetNames.join(" / ") : objective.target || "Any target";
}

/** Every kill objective of the listed quests that counts on this map, with kills needed per target. */
function KillSummary({
	mapKey,
	quests,
	detailsById,
	colors,
	onSelect,
	onHover,
}: {
	mapKey: string;
	quests: readonly QuestSummary[];
	detailsById: ReadonlyMap<string, FullQuest>;
	colors: ReadonlyMap<string, string>;
	onSelect: (questId: string) => void;
	onHover: (focus: QuestFocus) => void;
}) {
	const visited = useUserStore((state) => state.completedQuestObjectives);
	const kills = quests.flatMap((summary) => {
		const quest = detailsById.get(summary.id);
		return (quest?.objectives ?? [])
			.filter(
				(objective): objective is QuestObjectiveShootType =>
					objective.type === "shoot" && !visited[summary.id]?.[objective.id] && objectiveOnMap(objective, mapKey),
			)
			.map((objective) => ({ quest: summary, objective }));
	});
	const totals = new Map<string, number>();
	for (const { objective } of kills)
		totals.set(targetOf(objective), (totals.get(targetOf(objective)) ?? 0) + objective.count);
	if (!kills.length) return null;
	return (
		<section className="kill-summary" aria-label="Kill objectives">
			<h3 className="quest-detail-section">Kills needed</h3>
			<div className="kill-totals">
				{[...totals].map(([target, count]) => (
					<span key={target}>
						<strong>{count}</strong> {target}
					</span>
				))}
			</div>
			<ul className="kill-list">
				{kills.map(({ quest, objective }) => (
					<li key={objective.id}>
						<button
							type="button"
							onMouseEnter={() => onHover({ questId: quest.id, objectiveId: objective.id })}
							onClick={() => onSelect(quest.id)}
						>
							<QuestMarkerGlyph type="shoot" color={colors.get(quest.id) ?? "var(--me-faint)"} />
							<span className="kill-text">
								<span>
									<strong>{objective.count}×</strong> {targetOf(objective)}
									{objective.maps?.length ? "" : " · any map"}
								</span>
								<span className="kill-quest">{quest.name}</span>
								<span className="kill-description">{objective.description}</span>
							</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}

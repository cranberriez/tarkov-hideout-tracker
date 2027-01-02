"use client";

/* eslint-disable @next/next/no-img-element -- quest and trader art come from tarkov.dev at fixed sizes */
import { useEffect, useMemo, useRef, useState } from "react";
import { Tooltip } from "@/components/ui/floating-preview";
import { X } from "lucide-react";
import { QuestListItem } from "../../../quests/workspace/QuestListItem";
import { QuestTraderFilters } from "../../../quests/workspace/QuestFilterBar";
import { QuestWorkspaceProvider } from "../../../quests/workspace/QuestWorkspaceContext";
import { questMatchesSearch } from "../../../quests/workspace/quest-workspace-selector";
import { compareQuestTradersByOrder } from "@/lib/cfg/questTraderOrder";
import { useUserStore } from "@/lib/stores/useUserStore";
import type { FullQuest, QuestObjectiveShootType, QuestSummary } from "@/types/quests";
import {
	getAvailableObjectiveCategories,
	getQuestObjectiveCategories,
	getObjectiveCategory,
	OBJECTIVE_CATEGORY_SHORT_LABELS,
	type QuestObjectiveCategory,
} from "../../../quests/workspace/quest-workspace-utils";
import type { MapMarker } from "../../tarkov-map";
import { isKillOnMap, targetOf } from "./map-objectives";
import { QuestActionsProvider } from "../../../quests/QuestActionsContext";
import { buildQuestDataIndex } from "../../../quests/quest-data-index";
import { CATEGORY_TYPES } from "./quest-map-markers";
import { QuestMapIcon, QuestMarkerGlyph } from "./QuestMarkerGlyph";

export type QuestFocus = { anchor?: HTMLElement; questId: string; objectiveId?: string; objectiveType?: string } | null;

export default function MapQuestDrawer({
	killsOnly,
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
	quests: candidates,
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
	killsOnly: boolean;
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
	const quests = useMemo(
		() =>
			killsOnly
				? candidates.filter((q) => detailsById.get(q.id)?.objectives.some((o) => isKillOnMap(o, mapKey)))
				: candidates,
		[killsOnly, candidates, detailsById, mapKey],
	);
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
	const shownCategory = !killsOnly && category && categories.includes(category) ? category : null;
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
	const hoverRow = (focus: QuestFocus) => onHover(focus && { ...focus, anchor: rows.current.get(focus.questId) });
	useEffect(() => {
		if (highlighted) rows.current.get(highlighted)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
	}, [highlighted]);

	return (
		<aside
			id="map-quest-drawer"
			className="quest-sidebar @container"
			aria-label={killsOnly ? "Kill objectives" : "Active quests"}
		>
			<header className="quest-drawer-head">
				{killsOnly ? (
					<h2 className="px-2 text-xs font-semibold">{mapLabel} · Kill objectives</h2>
				) : (
					<>
						<button
							type="button"
							className="panel-toggle min-w-0"
							aria-pressed={!anyMap}
							onClick={() => onScope(false)}
						>
							<span className="truncate">{mapLabel}</span> {localCount}
						</button>
						<button type="button" className="panel-toggle shrink-0" aria-pressed={anyMap} onClick={() => onScope(true)}>
							Any map {anyCount}
						</button>
					</>
				)}
				<span className="ml-auto shrink-0 text-xs text-muted-foreground" aria-live="polite">
					{shown.length !== quests.length && `${shown.length} of ${quests.length}`}
				</span>
				<button
					type="button"
					className="icon-button"
					title={killsOnly ? "Close kills" : "Close quests"}
					onClick={onClose}
				>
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
					{!killsOnly && categories.length > 1 && (
						<div className="quest-filters" role="group" aria-label="Objective type">
							{categories.map((option) => (
								<button
									type="button"
									key={option}
									className={`quest-filter ${shownCategory === option ? "active" : ""}`}
									aria-pressed={shownCategory === option}
									onClick={() => onCategory(shownCategory === option ? null : option)}
								>
									<QuestMapIcon type={CATEGORY_TYPES[option]} size={11} /> {OBJECTIVE_CATEGORY_SHORT_LABELS[option]}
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
								{killsOnly
									? "No active kill objectives on this map."
									: anyMap
										? "No active any-map quests."
										: "No active quests on this map."}
							</p>
						)}
						{quests.length > 0 && shown.length === 0 && (
							<p className="quest-drawer-note">No quests match these filters.</p>
						)}
						{killsOnly ? (
							<KillSummary
								markers={markers}
								onShow={onShowObjective}
								mapKey={mapKey}
								quests={shown}
								detailsById={detailsById}
								colors={colors}
								onSelect={onSelect}
								onHover={onHover}
							/>
						) : (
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
														onMouseEnter={() => hoverRow({ questId: quest.id })}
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
															showTooltip={false}
															actions={
																<ObjectiveHints
																	onHover={hoverRow}
																	quest={quest}
																	spots={spots}
																	color={color}
																	onShow={onShowObjective}
																/>
															}
														/>
													</div>
												);
											})}
										</section>
									))}
								</QuestWorkspaceProvider>
							</QuestActionsProvider>
						)}
					</div>
				</div>
			</div>
		</aside>
	);
}

type ShowObjective = (spots: MapMarker[]) => void;

function ObjectiveDot({
	spots,
	label,
	type,
	color,
	onShow,
}: {
	spots: MapMarker[];
	label: string;
	type: string;
	color: string;
	onShow: ShowObjective;
}) {
	if (type === "shoot" && !spots.length) return null;
	const glyph = <QuestMarkerGlyph type={type} color={color} />;
	if (!spots.length)
		return (
			<span className="opacity-60" role="img" aria-label={label}>
				{glyph}
			</span>
		);
	return (
		<Tooltip content={<span className="text-[10px] font-semibold tracking-wider">JUMP TO</span>}>
			{(props) => (
				<button
					{...props}
					className="relative z-10 shrink-0 cursor-pointer rounded-full"
					type="button"
					aria-label={label}
					onClick={() => onShow(spots)}
				>
					{glyph}
				</button>
			)}
		</Tooltip>
	);
}

function ObjectiveHints({
	onHover,
	quest,
	spots,
	color,
	onShow,
}: {
	onHover: (focus: QuestFocus) => void;
	quest: QuestSummary;
	spots: MapMarker[];
	color: string;
	onShow: ShowObjective;
}) {
	// Mark and visit share a filter but have different symbols and jump destinations.
	const types = new Set(
		quest.objectiveTypes.map((type) => (type === "mark" ? type : CATEGORY_TYPES[getObjectiveCategory(type)])),
	);
	return (
		<div className="flex max-w-24 shrink-0 flex-wrap justify-end gap-1">
			{[...types].map((type) => {
				const category = getObjectiveCategory(type);
				const matches = spots.filter(
					(marker) => marker.groups.includes(category) && (marker.quest?.type === "mark") === (type === "mark"),
				);
				const label = type === "mark" ? "Mark" : OBJECTIVE_CATEGORY_SHORT_LABELS[category];
				return (
					<span
						key={type}
						className="relative z-10 empty:hidden"
						onMouseEnter={() =>
							onHover({ questId: quest.id, objectiveId: matches[0]?.quest?.objectiveId, objectiveType: type })
						}
						onMouseLeave={() => onHover({ questId: quest.id })}
					>
						<ObjectiveDot
							spots={matches}
							type={matches[0]?.quest?.type ?? type}
							color={color}
							label={matches.length ? `Show ${label} on map for ${quest.name}` : label}
							onShow={onShow}
						/>
					</span>
				);
			})}
		</div>
	);
}

/** Every kill objective of the listed quests that counts on this map, with kills needed per target. */
function KillSummary({
	markers,
	onShow,
	mapKey,
	quests,
	detailsById,
	colors,
	onSelect,
	onHover,
}: {
	markers: readonly MapMarker[];
	onShow: ShowObjective;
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
			.filter((objective): objective is QuestObjectiveShootType => isKillOnMap(objective, mapKey))
			.map((objective) => ({ quest: summary, objective, done: !!visited[summary.id]?.[objective.id] }));
	});
	const totals = new Map<string, number>();
	for (const { objective, done } of kills)
		if (!done) totals.set(targetOf(objective), (totals.get(targetOf(objective)) ?? 0) + objective.count);
	if (!kills.length) return null;
	return (
		<section className="kill-summary" aria-label="Kill objectives">
			<div className="kill-totals">
				{[...totals].map(([target, count]) => (
					<span key={target}>
						<strong>{count}</strong> {target}
					</span>
				))}
			</div>
			<ul className="kill-list">
				{kills.map(({ quest, objective, done }) => (
					<li
						key={quest.id + ":" + objective.id}
						className="flex items-center border-b border-highlight/10"
						onMouseEnter={(event) =>
							onHover({ anchor: event.currentTarget, questId: quest.id, objectiveId: objective.id })
						}
						onMouseLeave={() => onHover(null)}
					>
						<button className="kill-info" type="button" onClick={() => onSelect(quest.id)}>
							<span className={done ? "kill-text line-through opacity-60" : "kill-text"}>
								<span>
									<strong>{objective.count}×</strong> {targetOf(objective)}
									{!objective.maps?.length && !objective.locations?.length && !quest.map ? " · any map" : ""}
								</span>
								<span className="kill-quest">{quest.name}</span>
								<span className="kill-description">{objective.description}</span>
							</span>
						</button>
						<ObjectiveDot
							spots={markers.filter((m) => m.quest?.questId === quest.id && m.quest.objectiveId === objective.id)}
							type="shoot"
							color={colors.get(quest.id) ?? "var(--me-faint)"}
							label={`Show kill location for ${quest.name}`}
							onShow={onShow}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}

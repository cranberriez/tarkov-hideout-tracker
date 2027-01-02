import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Crosshair, Flag, KeyRound, List, MapPinned, ArrowUpRight } from "lucide-react";
import { ItemLink } from "@/components/entities/item-link";
import { ItemThumbnail } from "@/components/entities/item-thumbnail";
import { useQuestActions } from "../QuestActionsContext";
import { useQuestDetails } from "../useQuestDetails";
import { QuestObjectiveMap } from "./details/QuestObjectiveMap";
import { getQuestDetailMaps } from "./quest-detail-markers";
import { isCombat, orderedSections, type RaidBucket } from "./raid-plan";
import { useQuestWorkspace } from "./QuestWorkspaceContext";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { useModeRoute } from "@/lib/useModeRoute";
import { MAP_EXPLORER_MAPS, mapExplorerHref } from "@/lib/cfg/map-explorer";
import { END_OF_THE_LINE_PATH } from "@/lib/cfg/seasons";

export function RaidDestination({
	map,
	bucket,
	onBack,
}: {
	map: { key: string; name: string };
	bucket: RaidBucket;
	onBack: () => void;
}) {
	const { questHref, statusByQuestId, questsById } = useQuestWorkspace();
	const { itemById } = useQuestActions();
	const { mode } = useModeRoute();
	const [showMap, setShowMap] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const mapSectionRef = useRef<HTMLElement>(null);
	const sections = orderedSections(bucket);
	const ids = [...bucket.questIds].filter((id) => {
		const q = questsById.get(id);
		return q && ("objectives" in q || q.hasRequiredKeys || q.hasMappedLocation);
	});
	const details = useQuestDetails(ids);
	const tasks = new Set(sections.flatMap((s) => s.tasks.map((t) => t.quest.id + ":" + t.id)));
	const quests = details.quests.map((q) => ({
		...q,
		objectives: q.objectives.filter((o) => tasks.has(q.id + ":" + o.id)),
	}));
	const keys = new Map<string, string[][]>();
	for (const q of quests)
		for (const o of q.objectives) {
			if (o.requiredKeyIds?.length) keys.set(q.id + ":" + o.id, o.requiredKeyIds);
		}
	const requirements = [...new Map([...keys.values()].map((groups) => [JSON.stringify(groups), groups])).values()];
	const items = new Map(details.items.map((i) => [i.id, i]));
	function keyIcons(groups: string[][], names = false) {
		return groups.map((group, index) => (
			<span key={index} className="inline-flex items-center gap-1">
				{index > 0 && <span className="text-xs text-subtle-foreground">or</span>}
				{group.map((id) => {
					const item = items.get(id) ?? itemById[id];
					return item ? (
						<ItemLink
							key={id}
							item={item}
							aria-label={item.name}
							className="inline-flex items-center gap-1 rounded border border-highlight/10 bg-highlight/5 hover:border-brand/50"
						>
							<ItemThumbnail item={item} size={names ? 32 : 24} />
							{names && <span className="pr-2 text-xs">{item.shortName || item.name}</span>}
						</ItemLink>
					) : (
						<span key={id} className="text-xs text-warning">
							Missing key {id}
						</span>
					);
				})}
			</span>
		));
	}
	const locations = quests.flatMap((q) => getQuestDetailMaps(q)).filter((m) => m.key === map.key);
	const destination = { ...map, aliases: [], locationCount: locations.reduce((sum, m) => sum + m.locationCount, 0) };
	const links = MAP_EXPLORER_MAPS.filter(
		(m) => m.key === map.key || (map.key === "ground-zero" && m.key === "ground-zero-21"),
	);
	return (
		<>
			<div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-highlight/10 px-3 py-2 text-xs">
				<button
					type="button"
					onClick={onBack}
					className="flex items-center gap-1 py-1 text-muted-foreground hover:text-brand"
				>
					<ChevronLeft size={14} />
					All maps
				</button>
				<div className="mr-auto flex items-center gap-2 border-l border-highlight/15 pl-3">
					<h2 className="text-base font-semibold">{map.name}</h2>
					<span className="whitespace-nowrap tabular-nums text-muted-foreground">
						{bucket.questIds.size} {bucket.questIds.size === 1 ? "quest" : "quests"}
					</span>
				</div>
				<div className="flex flex-wrap items-center gap-3">
					{locations.length > 0 && (
						<div
							role="group"
							aria-label="View objectives"
							className="inline-flex rounded-md border border-highlight/15 bg-highlight/5 p-0.5"
						>
							{[false, true].map((isMap) => (
								<button
									key={String(isMap)}
									type="button"
									className="flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-brand/15 aria-pressed:text-brand focus-visible:outline-brand"
									aria-pressed={isMap === showMap}
									onClick={() => setShowMap(isMap)}
								>
									{isMap ? (
										<>
											<MapPinned size={15} />
											Objective map{" "}
											<span
												className="tabular-nums text-[11px]"
												aria-label={
													destination.locationCount === 1 ? "1 location" : destination.locationCount + " locations"
												}
											>
												({destination.locationCount})
											</span>
										</>
									) : (
										<>
											<List size={15} />
											Quest list
										</>
									)}
								</button>
							))}
						</div>
					)}
					{links.map((m, i) => (
						<Link
							key={m.key}
							href={mapExplorerHref(mode, m.key) + "?quests=1"}
							prefetch={false}
							title={i ? "Open Ground Zero 21+ map" : "Open full map"}
							className="inline-flex items-center gap-0.5 text-muted-foreground hover:text-brand"
						>
							{i ? "21+" : <span className="@max-[680px]/raid:sr-only">Open full map</span>} <ArrowUpRight size={15} />
						</Link>
					))}
					{map.key === "end-of-the-line" && (
						<Link href={END_OF_THE_LINE_PATH} className="text-info">
							Location preview ↗
						</Link>
					)}
				</div>
			</div>
			{details.pending && (
				<p role="status" className="px-4 py-2 text-xs text-muted-foreground">
					Loading keys and locations…
				</p>
			)}
			{(details.error || details.missingQuestIds.length > 0 || details.unresolvedItemIds.length > 0) && (
				<p role="alert" className="px-4 py-2 text-xs text-warning">
					Some details unavailable.{" "}
					{[details.error, ...details.missingQuestIds, ...details.unresolvedItemIds].filter(Boolean).join(", ")}{" "}
					<button onClick={details.retry} className="underline">
						Retry
					</button>
				</p>
			)}
			{requirements.length > 0 && (
				<div className="flex shrink-0 items-center gap-3 overflow-x-auto whitespace-nowrap border-b border-highlight/10 p-3 text-xs">
					<KeyRound size={15} className="shrink-0 text-warning" />
					Required keys
					{requirements.map((groups, i) => (
						<span key={i} className="flex gap-1">
							{keyIcons(groups, true)}
						</span>
					))}
				</div>
			)}
			{showMap && locations.length ? (
				<QuestObjectiveMap
					quest={quests}
					controller={{
						mapExpanded: expanded,
						expandMap: () => setExpanded(true),
						collapseMap: () => setExpanded(false),
						mapSectionRef,
						detailMaps: [destination],
						selectedDetailMapKey: map.key,
						selectedDetailMap: destination,
						hoveredObjectiveId: null,
						focusedObjectiveId: null,
						focusRequestKey: null,
						selectMarkerObjective: () => {},
						selectDetailMap: () => {},
					}}
				/>
			) : (
				<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
					{!sections.length && (
						<p className="py-6 text-sm text-muted-foreground">No matching objectives on this map.</p>
					)}
					{sections.map(({ label, tasks }) => {
						const Icon = isCombat(label) ? Crosshair : Flag;
						return (
							<section key={label} className="mt-4">
								<h3 className="flex items-center gap-2 rounded bg-highlight/5 px-3 py-2 text-sm font-semibold">
									<Icon size={15} className={isCombat(label) ? "text-warning" : "text-info"} />
									{label}
									<span className="text-xs font-normal text-muted-foreground">{tasks.length}</span>
								</h3>
								{tasks.map(({ quest, id, description, count, optional, anyMap }) => (
									<div
										key={quest.id + ":" + id}
										className="flex items-center gap-2 border-b border-highlight/10 px-3 py-2.5 hover:bg-highlight/5"
									>
										<Link
											className="min-w-0 flex-1 text-sm hover:text-brand"
											href={questHref(quest.id)}
											prefetch={false}
											scroll={false}
										>
											<span className="flex flex-wrap items-baseline gap-x-2">
												<strong className="font-medium">{quest.name}</strong>
												<span className="text-xs text-subtle-foreground">
													{quest.trader.name} · {statusByQuestId.get(quest.id)?.label}
												</span>
												{anyMap && (
													<span className="rounded bg-info/10 px-1.5 text-[10px] font-semibold text-info">ANY MAP</span>
												)}
											</span>
											<span className="mt-1 block text-xs leading-5 text-muted-foreground">
												{optional && "Optional · "}
												{count > 1 && !description.includes(" " + count + " ") ? count + " × " : ""}
												{description}
											</span>
										</Link>
										{keyIcons(keys.get(quest.id + ":" + id) ?? [])}
									</div>
								))}
							</section>
						);
					})}
					<QuestMobileMenuSpacer />
				</div>
			)}
		</>
	);
}

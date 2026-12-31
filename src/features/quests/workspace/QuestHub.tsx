import { QuestRowMap } from "./QuestRowMap";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Snowflake, Flag, MapPin, Route } from "lucide-react";
import { modeHref, questViewPath } from "@/lib/entity-routes";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { END_OF_THE_LINE_PATH } from "@/lib/cfg/seasons";
import { GAME_MODE_CONFIG } from "@/lib/game-mode";
import { useModeRoute } from "@/lib/useModeRoute";
import { useUserStore } from "@/lib/stores/useUserStore";
import { MAP_EXPLORER_MAPS, mapExplorerHref } from "@/lib/cfg/map-explorer";
import { QuestMapAccess } from "./QuestMapAccess";
import { QuestGuide } from "./QuestGuide";
import { referenceLine } from "./quest-supplements";
import { buildQuestHub } from "./quest-hub";
import { questMatchesSearch } from "./quest-workspace-selector";
import { QuestListItem } from "./QuestListItem";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

export function QuestHub({ view }: { view: "maps" | "lines" | "events" }) {
	const { quests, searchQuery, statusByQuestId, selectedQuestId, highlightedQuestId } = useQuestWorkspace();
	const { mode } = useModeRoute();
	const season = useUserStore((state) => (GAME_MODE_CONFIG[mode].seasonal ? state.selectedSeasonId : null));
	const current = useCurrentSeason();
	const previewSeason = view === "events" && !GAME_MODE_CONFIG[mode].seasonal ? current : null;
	const ignored = useUserStore((state) => state.ignoredQuests);
	const [preview, setPreview] = useState<string | null>(null);
	const [expanded, setExpanded] = useState<Record<string, boolean>>({});
	const [filterActive, setActiveOnly] = useState(view === "maps");
	const groups = useMemo(
		() => buildQuestHub(view, quests, season, previewSeason?.id),
		[view, quests, season, previewSeason],
	);
	const canFilter = view !== "events" || groups.some((group) => group.quests.length);
	const activeOnly = canFilter && filterActive;
	const query = searchQuery.trim().toLowerCase();
	return (
		<>
			<div className="flex min-h-10 items-center gap-2 border-b border-highlight/10 bg-[var(--card-bg)] px-3 text-xs">
				<strong className="mr-auto font-medium text-foreground">
					{view === "maps" ? "Raid maps" : view === "events" ? "Events & seasons" : "Map questlines"}
				</strong>
				{canFilter &&
					[true, false].map((active) => (
						<button
							type="button"
							key={String(active)}
							aria-pressed={activeOnly === active}
							onClick={() => setActiveOnly(active)}
							className="rounded px-2 py-1 text-subtle-foreground hover:text-foreground aria-pressed:bg-brand/10 aria-pressed:text-brand"
						>
							{active ? "Active" : "All quests"}
						</button>
					))}
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto p-3">
				{view === "maps" && (
					<QuestMapAccess
						key={[mode, season].join(":")}
						scope={[mode, season].join(":")}
						includeEndOfLine={season !== "season-1"}
					/>
				)}
				{!groups.length && (
					<p className="p-3 text-xs text-subtle-foreground">No events or seasons are currently listed.</p>
				)}
				<div
					className={
						view === "maps" ? "grid items-start gap-3 @min-[760px]:grid-cols-2 @min-[1160px]:grid-cols-3" : "grid gap-4"
					}
				>
					{groups.map((group) => {
						const reference = view === "maps" ? null : referenceLine(group.key, GAME_MODE_CONFIG[mode].seasonal);
						const links = MAP_EXPLORER_MAPS.filter(
							(m) => m.key === group.key || (group.key === "ground-zero" && m.key === "ground-zero-21"),
						);
						const matches = group.quests.filter(
							(q) =>
								(!activeOnly || (!ignored[q.id] && statusByQuestId.get(q.id)?.status === "active")) &&
								(!query || group.name.toLowerCase().includes(query) || questMatchesSearch(q, query)),
						);
						const Icon =
							view === "maps" ? MapPin : view === "lines" ? Route : group.key === "winter" ? Snowflake : Flag;
						const completed = group.quests.filter((q) => statusByQuestId.get(q.id)?.status === "completed").length;
						return (
							<section
								key={group.key}
								className="min-w-0 overflow-hidden rounded border border-highlight/10 bg-[var(--card-bg)]"
							>
								<div className="flex flex-wrap items-center gap-2 border-b border-highlight/10 bg-highlight/[0.035] px-3 py-2.5">
									<Icon size={15} className="text-brand" />
									<h2 className="text-sm font-semibold text-foreground">{group.name}</h2>
									<span className="mr-auto font-mono text-[11px] text-subtle-foreground">
										{group.quests.length > 0 &&
											(activeOnly ? matches.length + " active" : completed + " / " + group.quests.length + " done")}
									</span>
									{previewSeason?.id === group.key && (
										<Link
											prefetch={false}
											className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
											href={modeHref("KORD", questViewPath("events"))}
										>
											Open {previewSeason.name} quests <ArrowUpRight size={14} />
										</Link>
									)}
									{links.map((map, i) => (
										<Link
											key={map.key}
											aria-label={"Open " + map.name + " map with quests"}
											prefetch={false}
											href={mapExplorerHref(mode, map.key) + "?quests=1"}
											className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
										>
											{i === 0 ? "Open map" : map.name}
											<ArrowUpRight size={12} />
										</Link>
									))}
									{view !== "events" &&
										!links.length &&
										(group.key === "end-of-the-line" ? (
											<Link href={END_OF_THE_LINE_PATH} prefetch={false} className="text-xs text-brand hover:underline">
												Location preview ↗
											</Link>
										) : (
											<span className="text-[11px] text-subtle-foreground">Map unavailable</span>
										))}
								</div>
								{!matches.length && (!reference || activeOnly) && (
									<div className="px-3 py-4 text-xs text-subtle-foreground">
										{!group.quests.length
											? "No tracked quests in this catalog."
											: query
												? "No matching quests."
												: "No active quests."}
									</div>
								)}
								{reference && !activeOnly ? (
									<QuestGuide
										key={[mode, season, group.key].join(":")}
										scope={previewSeason?.id === group.key ? null : [mode, season, group.key].join(":")}
										line={reference}
										quests={group.quests}
										matches={matches}
										query={group.name.toLowerCase().includes(query) ? "" : query}
										renderRow={(q) => renderRow(q, group.key)}
									/>
								) : (
									matches
										.slice(0, view === "maps" && !expanded[group.key] ? 5 : matches.length)
										.map((q) => renderRow(q, group.key))
								)}
								{view === "maps" && matches.length > 5 && (
									<button
										type="button"
										aria-expanded={!!expanded[group.key]}
										onClick={() => setExpanded((current) => ({ ...current, [group.key]: !current[group.key] }))}
										className="flex w-full items-center gap-1 px-3 py-2 text-xs text-brand hover:bg-highlight/5"
									>
										<ChevronDown size={13} className={expanded[group.key] ? "rotate-180" : ""} />
										{expanded[group.key]
											? "Show fewer"
											: matches.length === 6
												? "1 more quest"
												: matches.length - 5 + " more quests"}
									</button>
								)}
							</section>
						);
					})}
				</div>
				<QuestMobileMenuSpacer />
			</div>
		</>
	);
	function renderRow(q: (typeof quests)[number], group: string) {
		const rowKey = group + ":" + q.id;
		const open = preview === rowKey;
		return (
			<div className="@container" key={q.id}>
				<QuestListItem
					compact
					includeElementId={false}
					mapRowKey={rowKey}
					mapOpen={open}
					onToggleMap={setPreview}
					questId={q.id}
					selected={selectedQuestId === q.id}
					highlighted={highlightedQuestId === q.id}
				/>
				{open && <QuestRowMap questId={q.id} onClose={() => setPreview(null)} />}
			</div>
		);
	}
}

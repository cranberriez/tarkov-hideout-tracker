import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { ChevronRight, MapPin } from "lucide-react";
import { useModeRoute } from "@/lib/useModeRoute";
import { GAME_MODE_CONFIG } from "@/lib/game-mode";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";
import { MAP_EXPLORER_MAPS } from "@/lib/cfg/map-explorer";
import { questMatchesSelectedMapGroups } from "../quest-map-groups";
import { buildQuestHub } from "./quest-hub";
import { filterEssentialQuests } from "./quest-list-model";
import { RaidDestination } from "./RaidDestination";
import { buildRaidPlan, raidDestination } from "./raid-plan";
import { useUserStore } from "@/lib/stores/useUserStore";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { useQuestWorkspace } from "./QuestWorkspaceContext";
import { QuestPaneWidth } from "./QuestPaneWidth";
import { QuestMapAccess } from "./QuestMapAccess";

const tab =
	"rounded px-2.5 py-1.5 font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-brand/10 aria-pressed:text-brand";
export function RaidMaps({ wide, onToggleWidth }: { wide: boolean; onToggleWidth: () => void }) {
	const { quests, filteredQuests, statusByQuestId, mapAccess, selectedMapKeys } = useQuestWorkspace();
	const { mode } = useModeRoute();
	const season = useUserStore((s) => (GAME_MODE_CONFIG[mode].seasonal ? s.selectedSeasonId : null));
	const ignored = useUserStore((s) => s.ignoredQuests);
	const checked = useUserStore((s) => s.completedQuestObjectives);
	const essential = useAppPreferencesStore((s) => s.questList.essential);
	const [active, setActive] = useState(false);
	const [selected, setSelected] = useState<string | null>(null);
	const groups = useMemo(() => buildQuestHub("maps", quests, season), [quests, season]);
	const plan = useMemo(() => {
		const allMaps = new Set<string>();
		const activeIds = new Set(
			quests
				.filter(
					(q) =>
						!ignored[q.id] &&
						statusByQuestId.get(q.id)?.status === "active" &&
						questMatchesSelectedMapGroups(q, allMaps, mapAccess.blocked),
				)
				.map((q) => q.id),
		);
		return buildRaidPlan(
			active ? quests : filterEssentialQuests(filteredQuests, essential),
			checked,
			activeIds,
			active,
		);
	}, [quests, filteredQuests, ignored, statusByQuestId, mapAccess.blocked, active, essential, checked]);
	const maps = groups.filter(
		(m) => !mapAccess.blocked.has(m.key) && (active || !selectedMapKeys.size || selectedMapKeys.has(m.key)),
	);
	const current = maps.find((m) => m.key === selected);
	return (
		<div className="@container/raid relative flex min-h-0 flex-1 flex-col">
			<div className="flex h-10 shrink-0 items-center gap-1 border-b border-highlight/10 bg-[var(--card-bg)] px-2 text-xs">
				<QuestPaneWidth wide={wide} onToggle={onToggleWidth} />{" "}
				<span className="mx-1 hidden h-4 w-px bg-highlight/15 lg:block" />
				<button className={tab} aria-pressed={!active} onClick={() => setActive(false)}>
					Filtered<span className="@max-[380px]/raid:sr-only"> quests</span>
				</button>
				<button className={tab} aria-pressed={active} onClick={() => setActive(true)}>
					Active
				</button>
				<div className="ml-auto lg:hidden">
					<QuestMapAccess maps={groups} access={mapAccess} />
				</div>
			</div>
			{current ? (
				<RaidDestination
					key={current.key}
					map={current}
					bucket={raidDestination(plan.buckets, current.key)}
					onBack={() => setSelected(null)}
				/>
			) : (
				<div className="@container min-h-0 flex-1 overflow-y-auto p-3">
					<div className="grid gap-3 @min-[740px]:grid-cols-2 @min-[1200px]:grid-cols-3">
						{maps.map((m) => {
							const { counts, questIds } = raidDestination(plan.buckets, m.key);
							const populated = questIds.size > 0;
							const art = MAP_EXPLORER_MAPS.some((x) => x.key === m.key && x.key !== "terminal");
							return (
								<button
									key={m.key}
									onClick={() => setSelected(m.key)}
									className={cn(
										"group flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors hover:border-brand/50 focus-visible:outline-brand",
										populated ? "border-brand/25" : "border-highlight/10",
									)}
								>
									<span className="flex w-full items-center gap-3 border-b border-highlight/10 bg-surface-raised pr-3">
										{art ? (
											<Image
												src={"/images/maps/" + m.key + ".webp"}
												alt=""
												width={112}
												height={60}
												className="h-16 w-24 object-cover @min-[440px]:w-28"
											/>
										) : (
											<span className="grid h-16 w-24 place-items-center bg-highlight/5 @min-[440px]:w-28">
												<MapPin size={20} />
											</span>
										)}
										<span
											className={cn("flex-1 font-semibold group-hover:text-brand", populated ? "text-base" : "text-sm")}
										>
											{m.name}
										</span>
										<span
											className={cn(
												"shrink-0 tabular-nums",
												populated
													? "rounded-md bg-brand/10 px-2 py-1 text-sm font-semibold text-brand"
													: "text-xs text-muted-foreground",
											)}
										>
											{questIds.size} {questIds.size === 1 ? "quest" : "quests"}
										</span>
										<ChevronRight size={15} className="text-subtle-foreground group-hover:text-brand" />
									</span>
									<span
										className={cn(
											"flex flex-wrap gap-x-4 gap-y-1 px-3 py-2.5",
											populated ? "text-sm text-foreground/85" : "text-xs text-muted-foreground",
										)}
									>
										{[...counts].map(([label, ids]) => (
											<span key={label}>
												<b className="mr-1 font-semibold tabular-nums text-foreground">{ids.size}</b> {label}
											</span>
										))}
										{!counts.size && "No matching objectives"}
									</span>
								</button>
							);
						})}
						{!maps.length && (
							<p className="p-4 text-sm text-muted-foreground">No maps match your filters and access settings.</p>
						)}
					</div>
					<QuestMobileMenuSpacer />
				</div>
			)}
		</div>
	);
}

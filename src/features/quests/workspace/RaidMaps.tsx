import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
	ArrowUpRight,
	Flag,
	Navigation,
	PackageOpen,
	ChevronDown,
	Crosshair,
	MapPin,
	Package,
	Globe,
} from "lucide-react";
import { useModeRoute } from "@/lib/useModeRoute";
import { MAP_EXPLORER_MAPS, mapExplorerHref } from "@/lib/cfg/map-explorer";
import { END_OF_THE_LINE_PATH } from "@/lib/cfg/seasons";
import { useUserStore } from "@/lib/stores/useUserStore";
import { eligibleQuestStock } from "@/lib/quests/quest-summary";
import { ItemThumbnail } from "@/components/entities/item-thumbnail";
import { ItemLink } from "@/components/entities/item-link";
import { useQuestActions } from "../QuestActionsContext";
import { QuestMobileMenuSpacer } from "./QuestMobileMenu";
import { useQuestWorkspace } from "./QuestWorkspaceContext";
import { QuestMapAccess, useMapAccess } from "./QuestMapAccess";
import { questMatchesSearch } from "./quest-workspace-selector";
import type { HubGroup } from "./quest-hub";
import { buildRaidPlan, raidSummary, isCombat, raidColumns, type RaidSupply, type RaidBucket } from "./raid-plan";
import { PreviewFact } from "@/components/entities/entity-preview";

function Supplies({ needs }: { needs: RaidSupply[] }) {
	const { itemById } = useQuestActions();
	const owned = useUserStore((s) => s.itemCounts);
	const categories = new Map<string, RaidSupply[]>();
	for (const need of needs) {
		const name = itemById[need.itemId]?.category?.name ?? "Other";
		const list = categories.get(name) ?? [];
		list.push(need);
		categories.set(name, list);
	}
	if (!needs.length) return null;
	return (
		<details className="group mb-3 rounded-md border border-highlight/10 bg-[var(--card-bg)]">
			<summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-foreground">
				<Package size={15} className="text-muted-foreground" />
				Items needed{" "}
				<span className="text-xs font-normal text-muted-foreground">Active quests · {needs.length} items</span>
				<ChevronDown className="ml-auto transition-transform group-open:rotate-180" size={14} />
			</summary>
			<div className="flex flex-wrap gap-x-5 gap-y-2 px-3 pb-3">
				{[...categories]
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([name, entries]) => (
						<div key={name} className="min-w-0">
							<h3 className="mb-1 text-[11px] text-muted-foreground">{name}</h3>
							<div className="flex flex-wrap gap-1">
								{entries.map((need) => {
									const item = itemById[need.itemId];
									if (!item)
										return (
											<span className="break-all text-xs text-warning" key={need.itemId}>
												Missing item {need.itemId} × {need.count}
											</span>
										);
									const have = eligibleQuestStock(need, owned[item.id]);
									const label =
										have +
										" / " +
										need.count +
										(need.firCount ? " · " + need.firCount + " found in raid required" : "");
									return (
										<ItemLink
											key={item.id}
											item={item}
											aria-label={item.name + " " + label}
											previewDetails={
												<PreviewFact label={need.quests.length === 1 ? "Quest" : "Quests"}>
													{need.quests.map((q) => (
														<span className="block mb-1 last:mb-0" key={q.id}>
															{q.name}
														</span>
													))}
												</PreviewFact>
											}
											className="relative rounded bg-highlight/5 hover:bg-highlight/10"
										>
											<ItemThumbnail item={item} size={44} foundInRaid={need.firCount > 0} />
											<span
												className={
													"absolute bottom-0 right-0 rounded-sm bg-background/90 px-1 text-[10px] tabular-nums " +
													(have >= need.count ? "text-brand" : "text-foreground")
												}
											>
												{have}/{need.count}
											</span>
										</ItemLink>
									);
								})}
							</div>
						</div>
					))}
			</div>
		</details>
	);
}

function Destination({ map, bucket }: { map: { name: string; key: string }; bucket?: RaidBucket }) {
	const { mode } = useModeRoute();
	const { questHref, selectedQuestId, statusByQuestId } = useQuestWorkspace();
	const [open, setOpen] = useState(false);
	const toggle = useRef<HTMLButtonElement>(null);
	const links = MAP_EXPLORER_MAPS.filter(
		(m) => m.key === map.key || (map.key === "ground-zero" && m.key === "ground-zero-21"),
	);
	const Icon = map.key === "any" ? Globe : MapPin;
	const expanded = open && !!bucket;
	function collapse() {
		setOpen(false);
		toggle.current?.focus({ preventScroll: true });
		toggle.current?.scrollIntoView({ block: "nearest" });
	}
	return (
		<section
			className="rounded-md border border-highlight/10 bg-card"
			onKeyDown={(event) => {
				if (expanded && event.key === "Escape" && !event.defaultPrevented) collapse();
			}}
		>
			<div className="flex flex-wrap items-center gap-3 rounded-t-md border-b border-highlight/10 bg-[var(--surface-raised)] px-3">
				<button
					ref={toggle}
					type="button"
					disabled={!bucket}
					aria-expanded={expanded}
					className="flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left text-sm font-semibold text-foreground enabled:hover:text-info"
					onClick={() => (expanded ? collapse() : setOpen(true))}
				>
					<Icon size={15} className="shrink-0 text-muted-foreground" />
					{map.name}
					<span className="text-xs font-normal tabular-nums text-muted-foreground">
						{bucket?.questIds.size ?? 0} {bucket?.questIds.size === 1 ? "quest" : "quests"}
					</span>
					{bucket && (
						<span className="ml-auto flex items-center gap-1 text-xs font-medium text-muted-foreground">
							{expanded ? "Collapse" : "Details"} <ChevronDown size={14} className={expanded ? "rotate-180" : ""} />
						</span>
					)}
				</button>
				{links.map((m, i) => (
					<Link
						key={m.key}
						href={mapExplorerHref(mode, m.key) + "?quests=1"}
						aria-label={"Open " + m.name + " map with quests"}
						prefetch={false}
						className="flex items-center gap-1 text-xs text-info hover:underline"
					>
						{i ? "21+" : "Open map"}
						<ArrowUpRight size={12} />
					</Link>
				))}
				{!links.length && map.key === "end-of-the-line" && (
					<Link className="text-xs text-info" href={END_OF_THE_LINE_PATH}>
						Location preview
					</Link>
				)}
			</div>
			{!bucket ? (
				<p className="px-3 py-2 text-xs text-subtle-foreground">No matching objectives</p>
			) : (
				<div className="grid grid-cols-1 gap-px bg-highlight/5 @min-[540px]:grid-cols-2 @min-[960px]:grid-cols-4">
					{raidColumns(bucket).map((section) => {
						const { label, tasks } = section;
						const combat = isCombat(label);
						const SymbolIcon = combat
							? Crosshair
							: label === "Items"
								? PackageOpen
								: label === "Travel & other"
									? Navigation
									: Flag;
						const lines = expanded ? [] : raidSummary(section, map.name);
						return (
							<div
								key={label}
								className={(tasks.length ? "flex" : "hidden @min-[960px]:flex") + " min-w-0 flex-col bg-card px-3 py-2"}
							>
								<h3 className="flex items-center gap-1.5 text-xs font-medium text-foreground">
									<SymbolIcon
										size={13}
										className={!tasks.length ? "text-subtle-foreground" : combat ? "text-warning" : "text-info"}
									/>
									{label}
									<span className="ml-auto text-[11px] tabular-nums text-subtle-foreground">{tasks.length}</span>
								</h3>
								{!tasks.length ? (
									<p className="mt-1.5 text-xs text-subtle-foreground">No objectives</p>
								) : expanded ? (
									tasks.map(({ quest, id, description, optional, count }) => (
										<Link
											key={quest.id + ":" + id}
											href={questHref(quest.id)}
											scroll={false}
											prefetch={false}
											className="mt-1 block border-t border-highlight/10 py-1.5 text-xs text-foreground aria-current:text-info"
											aria-current={quest.id === selectedQuestId ? "page" : undefined}
										>
											<strong className="font-medium">{quest.name}</strong>{" "}
											<span className="text-[11px] text-subtle-foreground">
												{quest.trader.name} · {statusByQuestId.get(quest.id)?.label}
											</span>
											<div className="mt-1 leading-4 text-muted-foreground">
												{optional ? "Optional · " : ""}
												{count > 1 ? count + " × " : ""}
												{description}
											</div>
										</Link>
									))
								) : (
									<button
										type="button"
										className="mt-1.5 flex items-start gap-1 text-left text-xs leading-4 text-muted-foreground"
										aria-label={"Review " + map.name + " " + label + " objectives"}
										onClick={() => {
											setOpen(true);
											toggle.current?.focus({ preventScroll: true });
										}}
									>
										<span className="line-clamp-2">{lines[0]}</span>
										{lines.length > 1 && <span className="ml-auto shrink-0 text-info">+{lines.length - 1}</span>}
									</button>
								)}
							</div>
						);
					})}
				</div>
			)}
		</section>
	);
}

export function RaidMaps({
	groups,
	activeOnly,
	scope,
	query,
	toolbar,
}: {
	groups: HubGroup[];
	activeOnly: boolean;
	scope: string;
	query: string;
	toolbar: (access: ReactNode) => ReactNode;
}) {
	const { quests, statusByQuestId } = useQuestWorkspace();
	const ignored = useUserStore((s) => s.ignoredQuests);
	const checked = useUserStore((s) => s.completedQuestObjectives);
	const access = useMapAccess(scope);
	const mapSearch = query && groups.some((m) => m.name.toLowerCase().includes(query));
	const plan = useMemo(() => {
		const active = new Set(
			quests.filter((q) => !ignored[q.id] && statusByQuestId.get(q.id)?.status === "active").map((q) => q.id),
		);
		const matching = new Set(
			groups.filter((m) => query && m.name.toLowerCase().includes(query)).flatMap((m) => m.quests.map((q) => q.id)),
		);
		return buildRaidPlan(
			quests.filter((q) => !query || matching.has(q.id) || questMatchesSearch(q, query)),
			checked,
			active,
			activeOnly,
		);
	}, [quests, ignored, statusByQuestId, checked, activeOnly, query, groups]);
	const maps = groups
		.filter(
			(m) =>
				!access.blocked.has(m.key) &&
				(!query || (mapSearch ? m.name.toLowerCase().includes(query) : plan.buckets.has(m.key))),
		)
		.sort((a, b) => (plan.buckets.get(b.key)?.questIds.size ?? 0) - (plan.buckets.get(a.key)?.questIds.size ?? 0));
	const cards = [...maps];
	if (!mapSearch && plan.buckets.has("any"))
		cards.splice(maps.filter((m) => plan.buckets.has(m.key)).length, 0, {
			key: "any",
			name: "Any map & other tasks",
			quests: [],
		});
	return (
		<>
			{toolbar(<QuestMapAccess maps={groups} access={access} />)}
			<div className="min-h-0 flex-1 overflow-y-auto p-3 [overflow-anchor:none]">
				{!mapSearch && <Supplies needs={plan.items} />}
				<div className="grid gap-3">
					{cards.map((map) => (
						<Destination key={map.key} map={map} bucket={plan.buckets.get(map.key)} />
					))}
				</div>
				{!cards.length && (
					<p className="p-4 text-sm text-muted-foreground">No maps match your search and access settings.</p>
				)}
				<QuestMobileMenuSpacer />
			</div>
		</>
	);
}

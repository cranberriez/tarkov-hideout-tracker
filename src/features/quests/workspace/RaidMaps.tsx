import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Crosshair, MapPin, Package, Globe } from "lucide-react";
import { useModeRoute } from "@/lib/useModeRoute";
import { MAP_EXPLORER_MAPS, mapExplorerHref } from "@/lib/cfg/map-explorer";
import { END_OF_THE_LINE_PATH } from "@/lib/cfg/seasons";
import { useUserStore } from "@/lib/stores/useUserStore";
import { eligibleQuestStock } from "@/lib/quests/quest-summary";
import { ItemThumbnail } from "@/components/entities/item-thumbnail";
import { ItemLink } from "@/components/entities/item-link";
import { useQuestActions } from "../QuestActionsContext";
import { useQuestWorkspace } from "./QuestWorkspaceContext";
import { QuestMapAccess, useMapAccess } from "./QuestMapAccess";
import { questMatchesSearch } from "./quest-workspace-selector";
import type { HubGroup } from "./quest-hub";
import { buildRaidPlan, raidSummary, isCombat, orderedSections, type RaidSupply, type RaidBucket } from "./raid-plan";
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
		<details open className="mb-3 rounded-md border border-highlight/10 bg-[var(--card-bg)]">
			<summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-foreground">
				<Package size={15} className="text-brand" />
				Items needed{" "}
				<span className="text-xs font-normal text-muted-foreground">Active quests · {needs.length} items</span>
				<ChevronDown className="ml-auto" size={14} />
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

function Destination({
	map,
	bucket,
	open,
	onToggle,
}: {
	map: { name: string; key: string };
	bucket?: RaidBucket;
	open: boolean;
	onToggle: () => void;
}) {
	const { mode } = useModeRoute();
	const { questHref, setListMode, selectedQuestId, statusByQuestId } = useQuestWorkspace();
	const links = MAP_EXPLORER_MAPS.filter(
		(m) => m.key === map.key || (map.key === "ground-zero" && m.key === "ground-zero-21"),
	);
	const Icon = map.key === "any" ? Globe : MapPin;
	const sections = orderedSections(bucket);
	return (
		<section
			className={
				"min-w-0 rounded-md border bg-[var(--card-bg)] " +
				(open ? "col-span-full border-brand/40" : "border-highlight/10")
			}
		>
			<div className="flex flex-wrap items-center gap-2 bg-highlight/[0.035] px-3">
				<button
					disabled={!bucket}
					aria-expanded={open}
					className="flex min-w-0 flex-1 items-center gap-2 py-3 text-left text-sm font-semibold text-foreground enabled:hover:text-brand"
					onClick={onToggle}
				>
					<Icon className="shrink-0 text-brand" size={15} />
					{map.name}
					<span className="text-xs font-normal tabular-nums text-muted-foreground">{bucket?.questIds.size ?? 0}</span>
					{bucket && <ChevronDown className={open ? "rotate-180" : ""} size={14} />}
				</button>
				{links.map((m, i) => (
					<Link
						key={m.key}
						href={mapExplorerHref(mode, m.key) + "?quests=1"}
						aria-label={"Open " + m.name + " map with quests"}
						prefetch={false}
						className="flex items-center gap-1 text-xs text-brand hover:underline"
					>
						{i ? "21+" : "Open map"}
						<ArrowUpRight size={12} />
					</Link>
				))}
				{!links.length && map.key === "end-of-the-line" && (
					<Link className="text-xs text-brand" href={END_OF_THE_LINE_PATH}>
						Location preview
					</Link>
				)}
			</div>
			{!bucket ? (
				<p className="px-3 py-2 text-xs text-subtle-foreground">No matching objectives</p>
			) : open ? (
				<div className="grid gap-x-6 gap-y-3 px-4 pb-4 @min-[850px]:grid-cols-2">
					{sections.map(({ label, tasks }) => (
						<div key={label}>
							<h3 className="border-b border-highlight/10 py-2 text-xs font-semibold text-brand">
								{label} · {tasks.length} {tasks.length === 1 ? "objective" : "objectives"}
							</h3>
							{tasks.map(({ quest, id, description, count, optional }) => (
								<Link
									key={quest.id + ":" + id}
									href={questHref(quest.id)}
									scroll={false}
									prefetch={false}
									onClick={(e) => {
										if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) setListMode("quests");
									}}
									className="block border-b border-highlight/5 py-2.5 leading-relaxed text-xs text-foreground hover:text-brand aria-current:text-brand"
									aria-current={quest.id === selectedQuestId ? "page" : undefined}
								>
									<strong>{quest.name}</strong>{" "}
									<span className="text-[11px] text-subtle-foreground">
										{quest.trader.name} · {statusByQuestId.get(quest.id)?.label}
									</span>
									<div className="mt-1 leading-5 text-muted-foreground">
										{optional ? "Optional · " : ""}
										{count > 1 ? count + " × " : ""}
										{description}
									</div>
								</Link>
							))}
						</div>
					))}
				</div>
			) : (
				<button
					className="block w-full divide-y divide-highlight/10 px-4 text-left text-xs leading-5 text-foreground/85 hover:bg-highlight/5"
					onClick={onToggle}
					aria-label={"Review " + map.name + " objectives"}
				>
					{sections.map((section) => {
						const lines = raidSummary(section);
						const combat = isCombat(section.label);
						const limit = combat ? 5 : 3;
						const extra = lines.length - limit;
						return (
							<span className="block py-3" key={section.label}>
								<span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-brand">
									{combat && <Crosshair className="shrink-0 text-warning" size={13} />}
									{section.label}
								</span>
								<span className="block space-y-2">
									{lines.slice(0, limit).map((line) => (
										<span key={line} className="flex items-start gap-2">
											<span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
											{line}
										</span>
									))}
									{extra > 0 && <span className="block pl-3 text-brand">+{extra} more</span>}
								</span>
							</span>
						);
					})}
				</button>
			)}
		</section>
	);
}

export function RaidMaps({
	groups,
	activeOnly,
	scope,
	query,
}: {
	groups: HubGroup[];
	activeOnly: boolean;
	scope: string;
	query: string;
}) {
	const { quests, statusByQuestId } = useQuestWorkspace();
	const ignored = useUserStore((s) => s.ignoredQuests);
	const checked = useUserStore((s) => s.completedQuestObjectives);
	const access = useMapAccess(scope);
	const [selected, setSelected] = useState("");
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
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
				<span>{maps.filter((m) => plan.buckets.has(m.key)).length} maps with objectives</span>
				<QuestMapAccess maps={groups} access={access} />
			</div>
			{!mapSearch && <Supplies needs={plan.items} />}
			<div className="grid items-start gap-3 @min-[740px]:grid-cols-2 @min-[1120px]:grid-cols-3">
				{cards.map((map) => (
					<Destination
						key={map.key}
						map={map}
						bucket={plan.buckets.get(map.key)}
						open={selected === map.key && plan.buckets.has(map.key)}
						onToggle={() => setSelected(selected === map.key ? "" : map.key)}
					/>
				))}
			</div>
			{!cards.length && (
				<p className="p-4 text-sm text-muted-foreground">No maps match your search and access settings.</p>
			)}
		</>
	);
}

"use client";

import {
	Columns3,
	CalendarDays,
	Map,
	List,
	Route,
	GitBranch,
	History,
	PanelTopClose,
	PanelTopOpen,
	Pin,
	Search,
	X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { useUIStore } from "@/lib/stores/useUIStore";
import { Tooltip } from "@/components/ui/floating-preview";
import { Button } from "@/components/ui/button";
import { QuestLogImportDialog } from "../import/QuestLogImportDialog";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

export function QuestActionBar({ quests, fullDetail }: { quests: QuestWorkspaceQuest[]; fullDetail: boolean }) {
	const {
		searchQuery,
		setSearchQuery,
		mode,
		setMode,
		listMode,
		setListMode,
		setSelectedQuestId,
		selectedQuestId,
		setOpenFilter,
		showQuestVisualizerIndex,
		showPinnedOnly,
		setShowPinnedOnly,
	} = useQuestWorkspace();
	const isMainNavHidden = useUIStore((state) => state.isMainNavHidden);
	const setMainNavHidden = useUIStore((state) => state.setMainNavHidden);

	const [importOpen, setImportOpen] = useState(false);
	return (
		<>
			<div
				data-quest-action-bar
				className={cn(
					"h-11 shrink-0 items-stretch border-b border-highlight/10 bg-[var(--card-bg)] px-1 lg:flex lg:h-12 lg:px-3",
					selectedQuestId || mode !== "details" ? "hidden" : "flex",
				)}
			>
				<nav className="flex flex-1 items-stretch lg:flex-none lg:gap-1" aria-label="Quest views">
					{(
						[
							["quests", "Quests", List],
							["maps", "Raid maps", Map],
							["events", "Events & seasons", CalendarDays],
							["lines", "Questlines", Route],
							["board", "Trader board", Columns3],
							["visualizer", "Visualizer", GitBranch],
						] as const
					).map(([id, label, Icon]) => {
						const secondary = id === "board" || id === "visualizer";
						const active = mode === "details" ? listMode === id : mode === id;
						return (
							<button
								type="button"
								key={id}
								aria-label={label}
								aria-pressed={active}
								className={cn(
									"flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap border-b-2 border-transparent px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-brand aria-pressed:border-brand aria-pressed:text-brand lg:flex-none lg:px-2.5 xl:px-3.5",
									secondary && "hidden lg:flex",
								)}
								onClick={() => {
									setOpenFilter(null);
									if (id === "board") setMode(active ? "details" : "board");
									else if (id === "visualizer") {
										if (active) setMode("details");
										else showQuestVisualizerIndex();
									} else {
										setMode("details");
										setListMode(id);
										setSelectedQuestId(null);
									}
								}}
							>
								<Icon size={15} className="hidden xl:block sm:max-lg:block" />
								{id === "events" ? (
									<>
										<span className="sm:hidden">Events</span>
										<span className="hidden sm:inline">{label}</span>
									</>
								) : (
									label
								)}
							</button>
						);
					})}
				</nav>
				<div className="ml-auto hidden min-w-0 flex-1 items-center justify-end gap-1 pl-4 lg:flex">
					<div className="mr-2 flex h-8 min-w-0 max-w-72 flex-1 items-center gap-2 rounded-md bg-highlight/5 px-2.5 text-subtle-foreground focus-within:ring-1 focus-within:ring-brand/60">
						<Search size={15} className="shrink-0" />
						<input
							aria-label="Search quests"
							value={searchQuery}
							onChange={(event) => {
								if (fullDetail) setSelectedQuestId(null);
								setSearchQuery(event.target.value);
							}}
							onKeyDown={(event) => {
								if (event.key === "Escape") setSearchQuery("");
							}}
							placeholder="Search quests…"
							className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-subtle-foreground"
						/>
						{searchQuery && (
							<Button variant="ghost" size="xs" iconOnly aria-label="Clear search" onClick={() => setSearchQuery("")}>
								<X size={14} />
							</Button>
						)}
					</div>
					<Tooltip content="Pinned quests" placement="bottom">
						{(props) => (
							<Button
								{...props}
								variant="ghost"
								iconOnly
								aria-label="Pinned"
								aria-pressed={showPinnedOnly}
								tone={showPinnedOnly ? "brand" : "neutral"}
								onClick={() => {
									setMode("details");
									if (fullDetail) setSelectedQuestId(null);
									setShowPinnedOnly(!showPinnedOnly);
								}}
							>
								<Pin size={16} className={showPinnedOnly ? "fill-current" : undefined} />
							</Button>
						)}
					</Tooltip>
					<Tooltip content="Quest history" placement="bottom">
						{(props) => (
							<Button
								{...props}
								variant="ghost"
								iconOnly
								aria-label="History"
								aria-pressed={mode === "details" && listMode === "history"}
								tone={mode === "details" && listMode === "history" ? "brand" : "neutral"}
								onClick={() => {
									setMode("details");
									if (fullDetail) setSelectedQuestId(null);
									setOpenFilter(null);
									setListMode(mode === "details" && listMode === "history" ? "quests" : "history");
								}}
							>
								<History size={16} />
							</Button>
						)}
					</Tooltip>
					<div className="mx-1 h-4 w-px bg-highlight/15" />
					<QuestLogImportDialog open={importOpen} onOpenChange={setImportOpen} quests={quests} />
					<Tooltip content={isMainNavHidden ? "Show navigation" : "Hide navigation"} placement="bottom">
						{(props) => (
							<Button
								{...props}
								variant="ghost"
								iconOnly
								aria-label={isMainNavHidden ? "Show navigation" : "Hide navigation"}
								aria-pressed={isMainNavHidden}
								onClick={() => setMainNavHidden(!isMainNavHidden)}
							>
								{isMainNavHidden ? <PanelTopOpen size={16} /> : <PanelTopClose size={16} />}
							</Button>
						)}
					</Tooltip>
				</div>
			</div>
		</>
	);
}

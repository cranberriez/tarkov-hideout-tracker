"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { QuestFilterSelectionPane, QuestFilterBar, QuestTraderBar } from "./QuestFilterBar";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";
import { Tooltip } from "@/components/ui/floating-preview";
import { QuestHub } from "./QuestHub";
import { QuestListPane } from "./QuestListPane";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

function browseRows(event: KeyboardEvent<HTMLDivElement>) {
	if (
		event.altKey ||
		event.ctrlKey ||
		event.metaKey ||
		event.shiftKey ||
		!(event.target instanceof HTMLAnchorElement) ||
		!event.target.hasAttribute("data-quest-row-link")
	)
		return;
	if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
	const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-quest-row-link]")).filter(
		(link) => link.getClientRects().length,
	);
	const next = links[links.indexOf(event.target) + (event.key === "ArrowUp" ? -1 : 1)];
	if (!next) return;
	event.preventDefault();
	next.focus();
	next.click();
}

/** Browser-rendered list and controls; the persistent workspace owns their state. */
export function QuestListSurface() {
	const { selectedQuestId, listMode, origin, openFilter, setOpenFilter, mode } = useQuestWorkspace();
	const labels = useAppPreferencesStore((s) => s.questList.sidebarLabels);
	const setQuestList = useAppPreferencesStore((s) => s.setQuestList);
	const expanded = labels && listMode !== "maps" && !selectedQuestId && mode === "details";
	const initialQuestId = useRef(selectedQuestId);
	useEffect(() => {
		const questId = initialQuestId.current;
		if (!questId) return;
		// The dynamic list can mount after the workspace's initial effect has run.
		const frame = requestAnimationFrame(() =>
			document.getElementById(`quest-workspace-${questId}`)?.scrollIntoView({ block: "center" }),
		);
		return () => cancelAnimationFrame(frame);
	}, []);

	return (
		<div
			className="relative flex min-h-0 flex-1"
			onKeyDown={(event) => {
				if (event.key === "Escape" && openFilter) setOpenFilter(null);
			}}
		>
			{(listMode === "quests" || listMode === "maps") && (
				<aside
					className={`hidden shrink-0 flex-col border-r border-highlight/10 bg-[var(--card-bg)] lg:flex ${expanded ? "w-52" : "w-14"}`}
				>
					<div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
						<QuestFilterBar expanded={expanded} />
						<div className="mx-3 h-px bg-highlight/10" />
						<QuestTraderBar expanded={expanded} />
					</div>
					{listMode !== "maps" && !selectedQuestId && mode === "details" && (
						<Tooltip placement="right" content={expanded ? "Collapse sidebar" : "Expand sidebar"}>
							{(props) => (
								<button
									{...props}
									type="button"
									className="flex h-10 shrink-0 items-center justify-center gap-2 border-t border-highlight/10 text-xs text-muted-foreground hover:bg-highlight/5 hover:text-brand"
									aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
									aria-expanded={expanded}
									onClick={() => setQuestList({ sidebarLabels: !labels })}
								>
									{expanded ? (
										<>
											<ChevronLeft size={16} />
											Collapse sidebar
										</>
									) : (
										<ChevronRight size={16} />
									)}
								</button>
							)}
						</Tooltip>
					)}
				</aside>
			)}
			<div inert={!!openFilter} onKeyDown={browseRows} className="@container flex min-w-0 flex-1 flex-col">
				{(origin === "lines" || origin === "events") && (
					<div className={listMode === origin ? "contents" : "hidden"}>
						<QuestHub key={origin} view={origin} />
					</div>
				)}
				{(listMode === "quests" || listMode === "maps" || listMode === "history") && <QuestListPane />}
			</div>
			{openFilter && (
				<div className={expanded ? "absolute inset-0 z-20 flex lg:left-52" : "absolute inset-0 z-20 flex lg:left-14"}>
					<div className="flex w-full flex-col border-r border-highlight/15 shadow-xl lg:max-w-sm">
						<QuestFilterSelectionPane section={openFilter} />
					</div>
					<button
						aria-label="Close filters"
						className="hidden flex-1 bg-shadow/25 lg:block"
						onClick={() => setOpenFilter(null)}
					/>
				</div>
			)}
		</div>
	);
}

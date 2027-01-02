"use client";

import { ChevronLeft, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { useQuestNavigation } from "../useQuestNavigation";
import { cn } from "@/lib/utils";
import { pushQuestUrl } from "../quest-routes";
import { QuestPaneWidth } from "./QuestPaneWidth";
import { QuestPaneDivider } from "./QuestPaneDivider";
import { QuestDetailDrawer } from "./QuestDetailDrawer";
import { QuestDetailRoute } from "./QuestDetailRoute";
import { QuestSelectionPrompt } from "./QuestSelectionPrompt";
import { useQuestWorkspace } from "./QuestWorkspaceContext";

function PaneLoading() {
	return (
		<div role="status" className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
			Loading view…
		</div>
	);
}

// Keep the routed detail outlet outside these browser-only boundaries: its public
// quest content must still be present in the HTML on a direct visit.
const QuestListSurface = dynamic(() => import("./QuestListSurface").then((module) => module.QuestListSurface), {
	ssr: false,
	loading: PaneLoading,
});
const QuestActionBar = dynamic(() => import("./QuestActionBar").then((module) => module.QuestActionBar), {
	ssr: false,
});
const QuestMobileMenu = dynamic(() => import("./QuestMobileMenu").then((module) => module.QuestMobileMenu), {
	ssr: false,
});
const QuestTraderBoardPane = dynamic(
	() => import("./QuestTraderBoardPane").then((module) => module.QuestTraderBoardPane),
	{ ssr: false, loading: PaneLoading },
);
const QuestVisualizerPane = dynamic(
	() => import("./QuestVisualizerPane").then((module) => module.QuestVisualizerPane),
	{ ssr: false, loading: PaneLoading },
);

const RaidMaps = dynamic(() => import("./RaidMaps").then((m) => m.RaidMaps), { ssr: false, loading: PaneLoading });

function useQuestTitle() {
	const { selectedQuestId, questsById } = useQuestWorkspace();
	const selected = selectedQuestId ? questsById.get(selectedQuestId) : null;
	// No navigation runs for in-place selection, so keep the tab title in step with the URL
	// (same strings as the routes' metadata, including after Back to the routed quest).
	useEffect(() => {
		if (selectedQuestId && !selected) return;
		document.title = selected
			? `${selected.name} – ${selected.trader.name} Quest · Tarkov Hideout Tracker`
			: "Escape from Tarkov Quests & Required Items · Tarkov Hideout Tracker";
	}, [selected, selectedQuestId]);
}

/**
 * Shows the routed page while it matches the URL's selection (direct visits keep their server-rendered
 * detail); after in-place selection, renders the selected quest from the workspace index plus its
 * CDN-cached detail request.
 */
function QuestDetailOutlet({ routed, displayId }: { routed: ReactNode; displayId: string | null }) {
	const { routedQuestId } = useQuestWorkspace();
	if (displayId === routedQuestId) return routed;
	return displayId ? <QuestDetailRoute key={displayId} questId={displayId} /> : <QuestSelectionPrompt />;
}

// Restore the list immediately. The outgoing pane floats above it only for the exit animation.
function useDetailSlide(active: boolean, selectedId: string | null) {
	const pane = useRef<HTMLElement>(null);
	const [lastId, setLastId] = useState(active ? selectedId : null);
	if (active && selectedId && lastId !== selectedId) setLastId(selectedId);
	if (!active && lastId) setLastId(null);
	const open = active && !!selectedId;
	const closing = active && !selectedId && !!lastId;
	const wasOpen = useRef(open);
	useLayoutEffect(() => {
		const entering = open && !wasOpen.current;
		wasOpen.current = open;
		if (!closing && !entering) return;
		const element = pane.current;
		if (!element?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			if (!closing) return;
			const frame = requestAnimationFrame(() => setLastId(null));
			return () => cancelAnimationFrame(frame);
		}
		const visible = { transform: "translateX(0)", opacity: 1 };
		const animation = element.animate(
			closing
				? [visible, { transform: "translateX(100%)", opacity: 0 }]
				: [{ transform: "translateX(12%)", opacity: 0 }, visible],
			{ duration: closing ? 145 : 180, easing: "cubic-bezier(.22,.75,.25,1)", fill: "both" },
		);
		animation.onfinish = () => {
			if (closing) setLastId(null);
			else animation.cancel();
		};
		return () => {
			animation.onfinish = null;
			animation.cancel();
		};
	}, [open, selectedId, closing]);
	return { pane, closing, displayId: closing ? lastId : selectedId };
}

/** `children` is the routed detail outlet: the selection prompt or `/quests/[questId]`. */
export function QuestWorkspace({
	quests,
	notice,
	children,
}: {
	quests: QuestWorkspaceQuest[];
	notice?: ReactNode;
	children: ReactNode;
}) {
	const {
		listMode,
		openFilter,
		mode,
		setMode,
		selectedQuestId,
		setSelectedQuestId,
		origin,
		indexHref,
		markInternalSelection,
		consumeInternalSelection,
	} = useQuestWorkspace();

	const raid = mode === "details" && listMode === "maps";
	const raidLayout = useAppPreferencesStore((s) => s.questList.raidLayout);
	const paneSize = useAppPreferencesStore((s) => (raid ? s.questList.raidSize : s.questList.detailSize));
	const setQuestList = useAppPreferencesStore((s) => s.setQuestList);
	const raidWide = raidLayout === "full";
	const raidSplit = raid && raidLayout === "split";
	const [overlayQuest, setOverlayQuest] = useState<string | null>(null);
	const overlay = listMode === "history" || mode === "visualizer";
	useQuestNavigation(overlay ? setOverlayQuest : null, true);
	useQuestTitle();
	const split = useAppPreferencesStore((state) => state.questSplitView);
	const setSplit = useAppPreferencesStore((state) => state.setQuestSplitView);
	const { pane, closing, displayId } = useDetailSlide(
		mode === "details" && origin === "quests",
		origin === "quests" ? selectedQuestId : null,
	);
	const drawer = origin !== "quests" && !!selectedQuestId;
	const detailSplit = mode === "details" && origin === "quests" && !!displayId && split;
	const [hiddenQuest, setHiddenQuest] = useState<string | null>(null);
	// Native history updates the selected ID after the hide action renders.
	const [lastSelection, setLastSelection] = useState(selectedQuestId);
	if (lastSelection !== selectedQuestId) {
		setLastSelection(selectedQuestId);
		if (selectedQuestId) setHiddenQuest(null);
	}
	if (hiddenQuest && (listMode !== "quests" || mode !== "details")) setHiddenQuest(null);
	useEffect(() => {
		if (!selectedQuestId || drawer || mode !== "details" || openFilter) return;
		function closeQuest(event: KeyboardEvent) {
			if (
				event.key !== "Escape" ||
				event.defaultPrevented ||
				event.repeat ||
				event.isComposing ||
				document.fullscreenElement
			)
				return;
			if (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))
				return;
			const overlays = document.querySelectorAll(
				'[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],:popover-open',
			);
			if (
				Array.from(overlays).some((el) => el.getClientRects().length && getComputedStyle(el).visibility === "visible")
			)
				return;
			setSelectedQuestId(null);
		}
		window.addEventListener("keydown", closeQuest);
		return () => window.removeEventListener("keydown", closeQuest);
	}, [selectedQuestId, drawer, mode, openFilter, setSelectedQuestId]);
	const fullDetail = mode === "details" && !drawer && !!selectedQuestId && !split;
	const hiddenPane = (raid && raidLayout === "hidden") || (!selectedQuestId && !!hiddenQuest);
	function restorePane() {
		if (raid) setQuestList({ raidLayout: "split" });
		else if (hiddenQuest) setSelectedQuestId(hiddenQuest);
		else setSplit(true);
	}
	useEffect(() => {
		document.body.classList.add("quest-workspace-active");
		return () => document.body.classList.remove("quest-workspace-active");
	}, []);
	// Back/Forward, search, and shared links show the selected quest's details even when the
	// visualizer is open. Workspace-initiated selection keeps the current mode.
	const previousQuestId = useRef(selectedQuestId);
	useEffect(() => {
		if (previousQuestId.current === selectedQuestId) return;
		previousQuestId.current = selectedQuestId;
		if (consumeInternalSelection(selectedQuestId) || !selectedQuestId || drawer) return;
		setMode("details");
		requestAnimationFrame(() =>
			document.getElementById(`quest-workspace-${selectedQuestId}`)?.scrollIntoView({ block: "center" }),
		);
	}, [consumeInternalSelection, selectedQuestId, setMode, drawer]);
	return (
		<main data-quest-workspace className="flex min-h-0 flex-col self-stretch overflow-clip">
			<QuestActionBar quests={quests} fullDetail={fullDetail} />
			{notice}
			<div
				data-quest-workspace-grid
				style={
					raidSplit || detailSplit
						? ({
								"--pane-size": paneSize,
								"--list-edge":
									"calc(100% * 2 / 3 + (var(--quest-list-width) - 100% * 2 / 3) * var(--drag-size,var(--pane-size)))",
							} as CSSProperties)
						: undefined
				}
				className={cn(
					"relative grid min-h-0 flex-1 grid-cols-1 grid-rows-1 overflow-clip bg-[var(--background)] [--quest-list-width:clamp(460px,39vw,680px)]",
					(raidSplit || (detailSplit && !closing)) && "lg:grid-cols-[var(--list-edge)_minmax(0,1fr)]",
					mode === "visualizer" && "lg:grid-cols-[var(--quest-list-width)_minmax(0,1fr)]",
				)}
			>
				<section
					className={cn(
						"min-h-0 min-w-0 flex-col border-highlight/10 lg:border-r",
						mode === "details" && !raid && (!selectedQuestId || drawer) ? "flex" : "hidden",
						raid && openFilter && "max-lg:absolute max-lg:inset-0 max-lg:z-30 max-lg:flex max-lg:bg-background",

						mode !== "board" && !fullDetail && !(raid && raidWide) && "lg:flex",
					)}
					data-quest-list-pane
				>
					<QuestListSurface />
				</section>
				{(raid || detailSplit || fullDetail || hiddenPane) && !closing && (
					<QuestPaneDivider
						key={raid ? "raid" : "details"}
						layout={hiddenPane ? "hidden" : (raidWide && raid) || fullDetail ? "full" : "split"}
						label={raid ? "Raid map" : "Quest details"}
						size={paneSize}
						onResize={(size) => setQuestList(raid ? { raidSize: size } : { detailSize: size })}
						onSnap={(layout) => {
							if (layout === "split") restorePane();
							else if (raid) setQuestList({ raidLayout: layout });
							else if (layout === "full") setSplit(false);
							else {
								setHiddenQuest(selectedQuestId);
								setSelectedQuestId(null);
							}
						}}
					/>
				)}
				{hiddenPane && (
					<button
						className="absolute right-7 top-1/2 z-10 hidden -translate-y-1/2 items-center gap-1 rounded-md border border-brand/30 bg-card px-2 py-3 text-xs font-semibold text-brand shadow-lg hover:bg-surface-raised lg:flex [writing-mode:vertical-rl]"
						onClick={restorePane}
					>
						<ChevronLeft size={15} />
						{hiddenQuest ? "Show quest details" : "Show raid maps"}
					</button>
				)}
				<section
					ref={pane}
					inert={closing}
					className={cn(
						"min-h-0 min-w-0 flex-col bg-background",
						raid || mode !== "details" || displayId ? "flex" : "hidden",
						raid && raidLayout === "hidden" && "lg:hidden",
						closing && "pointer-events-none absolute inset-0 z-30 motion-reduce:invisible",
						closing && split && "lg:left-[var(--list-edge)]",
					)}
				>
					{mode === "details" && displayId && (
						<div
							data-quest-mobile-back-bar
							className="flex h-10 shrink-0 items-center gap-1 px-2 border-b border-highlight/10 bg-[var(--card-bg)] text-xs font-medium"
						>
							<QuestPaneWidth wide={!split} onToggle={() => setSplit(!split)} />{" "}
							<span className="mx-1 hidden h-4 w-px bg-highlight/15 lg:block" />
							<Link
								href={indexHref}
								prefetch={false}
								scroll={false}
								onClick={() => markInternalSelection(null)}
								className="flex h-7 items-center gap-1.5 rounded px-2 text-muted-foreground hover:bg-highlight/5 hover:text-brand"
							>
								<X size={15} /> Close
							</Link>
						</div>
					)}
					{origin === "board" && (
						<div className={mode === "board" ? "contents" : "hidden"}>
							<QuestTraderBoardPane />
						</div>
					)}
					{raid ? (
						<RaidMaps wide={raidWide} onToggleWidth={() => setQuestList({ raidLayout: raidWide ? "split" : "full" })} />
					) : mode === "board" ? null : mode === "visualizer" ? (
						<QuestVisualizerPane />
					) : drawer ? null : (
						<QuestDetailOutlet routed={children} displayId={displayId} />
					)}
				</section>
			</div>
			{drawer && (
				<QuestDetailDrawer onClose={() => pushQuestUrl(indexHref)}>
					<QuestDetailOutlet routed={children} displayId={selectedQuestId} />
				</QuestDetailDrawer>
			)}
			{overlay && overlayQuest && (
				<QuestDetailDrawer onClose={() => setOverlayQuest(null)}>
					<QuestDetailRoute questId={overlayQuest} />
				</QuestDetailDrawer>
			)}
			<QuestMobileMenu />
		</main>
	);
}

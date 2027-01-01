"use client";

import { ChevronLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";
import type { QuestWorkspaceQuest } from "@/types/quests";
import { useModeRoute } from "@/lib/useModeRoute";
import { cn } from "@/lib/utils";
import { isQuestWorkspaceUrl, pushQuestUrl } from "../quest-routes";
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

/**
 * Quest links inside the workspace select in place: a plain left click on any same-mode link to
 * the quest index or a quest pushes native history (which Next syncs to `usePathname`) instead of
 * a route navigation, so no server render or route payload is fetched. Modified clicks, new tabs,
 * direct visits and reloads still use the cached quest routes.
 */
function useInPlaceQuestLinks() {
	const { mode } = useModeRoute();
	useEffect(() => {
		function onClick(event: MouseEvent) {
			if (event.defaultPrevented || event.button !== 0) return;
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
			if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return;
			if (anchor.target && anchor.target !== "_self") return;
			const url = new URL(anchor.href);
			if (url.origin !== window.location.origin || !isQuestWorkspaceUrl(url, mode)) return;
			// Capture phase: Next's Link sees the prevented default and skips its navigation; link
			// onClick handlers (selection marks, mode switches) still run.
			event.preventDefault();
			const href = `${url.pathname}${url.search}${url.hash}`;
			const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
			if (href !== current) pushQuestUrl(href);
		}
		document.addEventListener("click", onClick, true);
		return () => document.removeEventListener("click", onClick, true);
	}, [mode]);
}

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
	const { mode, setMode, selectedQuestId, origin, indexHref, markInternalSelection, consumeInternalSelection } =
		useQuestWorkspace();
	useInPlaceQuestLinks();
	useQuestTitle();
	const split = useAppPreferencesStore((state) => state.questSplitView);
	const setSplit = useAppPreferencesStore((state) => state.setQuestSplitView);
	const { pane, closing, displayId } = useDetailSlide(
		mode === "details" && origin === "quests",
		origin === "quests" ? selectedQuestId : null,
	);
	const drawer = origin !== "quests" && !!selectedQuestId;
	const fullDetail = mode === "details" && !drawer && !!selectedQuestId && !split;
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
				className={cn(
					"relative grid min-h-0 flex-1 grid-cols-1 grid-rows-1 overflow-clip bg-[var(--background)] [--quest-list-width:clamp(460px,39vw,680px)]",
					(mode === "visualizer" || (mode === "details" && !drawer && selectedQuestId && split)) &&
						"lg:grid-cols-[var(--quest-list-width)_minmax(0,1fr)]",
				)}
			>
				<section
					className={cn(
						"min-h-0 min-w-0 flex-col border-highlight/10 lg:border-r",
						mode === "details" && (!selectedQuestId || drawer) ? "flex" : "hidden",
						mode !== "board" && !fullDetail && "lg:flex",
					)}
					data-quest-list-pane
				>
					<QuestListSurface />
				</section>
				<section
					ref={pane}
					inert={closing}
					className={cn(
						"min-h-0 min-w-0 flex-col bg-background",
						mode !== "details" || displayId ? "flex" : "hidden",
						closing && "pointer-events-none absolute inset-0 z-30 motion-reduce:invisible",
						closing && split && "lg:left-[var(--quest-list-width)]",
					)}
				>
					{mode === "details" && displayId && (
						<div
							data-quest-mobile-back-bar
							className="flex h-10 shrink-0 items-stretch justify-between border-b border-highlight/10 bg-[var(--card-bg)] text-xs font-medium"
						>
							<Link
								href={indexHref}
								prefetch={false}
								scroll={false}
								onClick={() => markInternalSelection(null)}
								className="flex items-center gap-2 px-4 text-foreground transition-colors hover:text-brand"
							>
								<ChevronLeft size={16} /> Back to{" "}
								{
									{
										quests: "quests",
										maps: "raid maps",
										lines: "questlines",
										events: "events & seasons",
										board: "trader board",
									}[origin]
								}
							</Link>
							<button
								type="button"
								className="hidden items-center gap-2 px-4 text-muted-foreground hover:bg-highlight/5 hover:text-brand lg:flex"
								onClick={() => setSplit(!split)}
							>
								{split ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
								{split ? "Full width" : "Split view"}
							</button>
						</div>
					)}
					{origin === "board" && (
						<div className={mode === "board" ? "contents" : "hidden"}>
							<QuestTraderBoardPane />
						</div>
					)}
					{mode === "board" ? null : mode === "visualizer" ? (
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
			<QuestMobileMenu />
		</main>
	);
}

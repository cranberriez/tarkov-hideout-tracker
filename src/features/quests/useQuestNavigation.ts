"use client";
import { useEffect } from "react";
import { useModeRoute } from "@/lib/useModeRoute";
import { questLinkDestination, QUEST_SELECTION, pushQuestUrl } from "./quest-routes";

/** Capture before Next Link navigates. Keep modified clicks and other profiles native. */
export function useQuestNavigation(setId: ((id: string) => void) | null, workspace = false) {
	const { mode } = useModeRoute();
	useEffect(() => {
		function select(event: Event) {
			const { detail } = event as CustomEvent<{ mode: string; id: string }>;
			if (!setId || detail.mode !== mode) return;
			event.preventDefault();
			setId(detail.id);
		}
		function click(event: MouseEvent) {
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey
			)
				return;
			const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
			if (
				!(anchor instanceof HTMLAnchorElement) ||
				anchor.hasAttribute("download") ||
				(anchor.target && anchor.target !== "_self")
			)
				return;
			const destination = questLinkDestination(new URL(anchor.href), window.location.origin, mode, workspace, !!setId);
			if (!destination) return;
			event.preventDefault();
			if (destination.kind === "drawer") setId?.(destination.id);
			else pushQuestUrl(destination.href);
		}
		window.addEventListener(QUEST_SELECTION, select);
		document.addEventListener("click", click, true);
		return () => {
			window.removeEventListener(QUEST_SELECTION, select);
			document.removeEventListener("click", click, true);
		};
	}, [mode, setId, workspace]);
}

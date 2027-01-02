"use client";

import dynamic from "next/dynamic";
import { Fullscreen, Maximize2, Minimize2, Shrink } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FullQuest } from "@/types/quests";
import type { useQuestDetailsController } from "../useQuestDetailsController";

const LazyQuestObjectivesMap = dynamic(
	() => import("@/features/maps/explorer/quests/QuestObjectivesMap").then((module) => module.QuestObjectivesMap),
	{
		ssr: false,
		loading: () => <MapLoadingPlaceholder label="Loading objective map…" />,
	},
);

export function QuestObjectiveMap({
	quest,
	controller,
}: {
	quest: FullQuest | FullQuest[];
	controller: Pick<
		ReturnType<typeof useQuestDetailsController>,
		| "mapExpanded"
		| "expandMap"
		| "collapseMap"
		| "hoveredObjectiveId"
		| "mapSectionRef"
		| "detailMaps"
		| "selectedDetailMapKey"
		| "selectedDetailMap"
		| "focusedObjectiveId"
		| "focusRequestKey"
		| "selectMarkerObjective"
		| "selectDetailMap"
	>;
}) {
	const {
		mapExpanded,
		expandMap,
		collapseMap,
		hoveredObjectiveId,
		mapSectionRef,
		detailMaps,
		selectedDetailMapKey,
		selectedDetailMap,
		focusedObjectiveId,
		focusRequestKey,
		selectMarkerObjective,
		selectDetailMap,
	} = controller;
	const [fullscreen, setFullscreen] = useState(false);
	useEffect(() => {
		const sync = () => setFullscreen(document.fullscreenElement === mapSectionRef.current);
		const escape = (e: KeyboardEvent) => {
			if (e.key !== "Escape" || e.defaultPrevented || document.fullscreenElement) return;
			if (!mapExpanded && !mapSectionRef.current?.matches(":popover-open")) return;
			e.preventDefault();
			if (mapSectionRef.current?.matches(":popover-open")) mapSectionRef.current.hidePopover();
			else if (mapExpanded) collapseMap();
		};
		document.addEventListener("fullscreenchange", sync);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("fullscreenchange", sync);
			document.removeEventListener("keydown", escape);
		};
	}, [mapExpanded, collapseMap, mapSectionRef]);
	if (!selectedDetailMap) return null;

	async function toggleFullscreen() {
		const section = mapSectionRef.current;
		if (!section) return;
		if (document.fullscreenElement === section) return document.exitFullscreen();
		if (fullscreen) return section.hidePopover();
		try {
			await section.requestFullscreen();
		} catch {
			// Embedded browsers may disallow the Fullscreen API. Use the viewport top layer.
			section.setAttribute("popover", "manual");
			section.showPopover();
			setFullscreen(true);
		}
	}
	const panelLabel = Array.isArray(quest)
		? mapExpanded
			? "Return to raid plan"
			: "Expand map"
		: mapExpanded
			? "Return to quest details"
			: "Expand map to details panel";
	const screenLabel = fullscreen ? "Exit fullscreen" : "Fullscreen map";

	return (
		<div className={Array.isArray(quest) ? "min-h-64 flex-1" : "mb-7 h-[clamp(240px,32dvh,340px)]"}>
			<section
				ref={mapSectionRef}
				aria-label="Objective locations"
				onToggle={(event) => {
					if (event.newState === "closed") {
						event.currentTarget.removeAttribute("popover");
						setFullscreen(false);
					}
				}}
				className={cn(
					"flex flex-col overflow-hidden bg-[var(--background)] text-foreground",
					fullscreen
						? "fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 p-0"
						: mapExpanded
							? "absolute inset-0 z-50"
							: "relative h-full rounded-lg border border-highlight/10",
				)}
			>
				<div className="flex shrink-0 items-center gap-1 border-b border-highlight/10 bg-[var(--card-bg)] px-2 py-1.5">
					<div className="flex min-w-0 flex-1 flex-wrap items-center gap-1" aria-label="Quest objective maps">
						{detailMaps.length === 1 ? (
							<span className="truncate px-1 text-xs font-medium">
								{selectedDetailMap.name} · {selectedDetailMap.locationCount} location
								{selectedDetailMap.locationCount === 1 ? "" : "s"}
							</span>
						) : (
							detailMaps.map((map) => (
								<Button
									key={map.key}
									size="xs"
									selected={map.key === selectedDetailMapKey}
									aria-pressed={map.key === selectedDetailMapKey}
									onClick={() => selectDetailMap(map.key)}
								>
									{map.name} · {map.locationCount}
								</Button>
							))
						)}
					</div>
					{!fullscreen && (
						<Button
							iconOnly
							size="sm"
							title={panelLabel}
							aria-label={panelLabel}
							aria-expanded={mapExpanded}
							onClick={mapExpanded ? collapseMap : expandMap}
						>
							{mapExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
						</Button>
					)}
					<Button iconOnly size="sm" title={screenLabel} aria-label={screenLabel} onClick={toggleFullscreen}>
						{fullscreen ? <Shrink size={16} /> : <Fullscreen size={16} />}
					</Button>
				</div>
				<div className="relative min-h-0 flex-1 overflow-hidden bg-[var(--background)]">
					<LazyQuestObjectivesMap
						key={`${Array.isArray(quest) ? "raid" : quest.id}:${selectedDetailMap.key}`}
						quest={quest}
						mapKey={selectedDetailMap.key}
						hoveredObjectiveId={hoveredObjectiveId}
						focusedObjectiveId={focusedObjectiveId}
						focusRequestKey={focusRequestKey}
						onObjectiveSelect={selectMarkerObjective}
					/>
				</div>
			</section>
		</div>
	);
}

function MapLoadingPlaceholder({ label }: { label: string }) {
	return (
		<div className="flex h-full items-center justify-center bg-[var(--background)] p-8 text-center">
			<div>
				<span className="mx-auto block h-5 w-5 animate-spin rounded-full border-2 border-highlight/10 border-t-brand" />
				<p className="mt-3 text-xs font-medium text-subtle-foreground">{label}</p>
			</div>
		</div>
	);
}

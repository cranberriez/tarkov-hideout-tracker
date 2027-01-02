"use client";

/* eslint-disable @next/next/no-img-element -- remote task and trader artwork */
import { autoUpdate, offset, shift, useFloating } from "@floating-ui/react-dom";
import { useEffect, useState } from "react";
import type { QuestWorkspaceQuest } from "@/types/quests";
import type { ItemSummary } from "@/types/items";
import { getCombinedMapKey, isObjectiveLocationOnMap } from "../../../quests/quest-map-match";
import { getObjectiveCategory } from "../../../quests/workspace/quest-workspace-utils";
import { QuestMarkerGlyph } from "./QuestMarkerGlyph";

export function QuestPreview({
	quest,
	mapKey,
	items,
	color,
	objectiveId,
	objectiveType,
	tags,
	floorName,
	anchor,
}: {
	quest: QuestWorkspaceQuest;
	mapKey: string;
	items: readonly ItemSummary[];
	color: string;
	objectiveId?: string;
	objectiveType?: string;
	tags?: readonly string[];
	floorName?: string;
	anchor?: HTMLElement;
}) {
	const fromList = !!anchor;
	const [ready, setReady] = useState(!fromList);
	const { refs, floatingStyles, isPositioned } = useFloating({
		elements: { reference: anchor ?? null },
		placement: "right",
		whileElementsMounted: autoUpdate,
		middleware: [offset(20), shift({ padding: 12, crossAxis: true })],
	});
	useEffect(() => {
		if (!fromList) return;
		const timer = window.setTimeout(() => setReady(true), 170);
		return () => window.clearTimeout(timer);
	}, [fromList]);
	if (fromList && !ready) return null;

	const key = getCombinedMapKey(mapKey);
	const objectives =
		"objectives" in quest
			? quest.objectives.filter((o) => {
					if (objectiveId) return o.id === objectiveId;
					if (objectiveType && getObjectiveCategory(o.type) !== getObjectiveCategory(objectiveType)) return false;
					if (o.maps?.length)
						return o.maps.some((map) => [map.normalizedName, map.name].some((name) => getCombinedMapKey(name) === key));
					return !o.locations?.length || o.locations.some((location) => isObjectiveLocationOnMap(location, mapKey));
				})
			: [];
	const keys = new Set(
		objectives
			.flatMap((o) => o.requiredKeyIds ?? [])
			.map((group) => group.map((id) => items.find((item) => item.id === id)?.name ?? id).join(" or ")),
	);
	const type = objectives[0]?.type ?? objectiveType;
	return (
		<div
			className="marker-cards quest-preview"
			ref={anchor ? refs.setFloating : undefined}
			style={
				anchor
					? { ...floatingStyles, right: "auto", bottom: "auto", visibility: isPositioned ? "visible" : "hidden" }
					: undefined
			}
		>
			<article className="marker-card">
				{quest.taskImageLink && (
					<img
						className="quest-detail-art"
						src={quest.taskImageLink}
						alt=""
						onError={(e) => {
							e.currentTarget.hidden = true;
						}}
					/>
				)}
				<div className="marker-card-head">
					{type && <QuestMarkerGlyph type={type} color={color} />}
					<strong>{quest.name}</strong>
				</div>
				<div className="quest-detail-meta">
					{quest.trader.imageLink && <img src={quest.trader.imageLink} alt="" />}
					{[quest.trader.name, ...(tags ?? []), floorName].filter(Boolean).join(" · ")}
				</div>
				{objectives.slice(0, 3).map((o) => (
					<p key={o.id}>{o.description}</p>
				))}
				{objectives.length > 3 && (
					<span className="text-xs text-muted-foreground">+{objectives.length - 3} more objectives</span>
				)}
				{!("objectives" in quest) && <p className="line-clamp-3">{quest.objectiveSearchText}</p>}
				{keys.size > 0 && <p className="quest-objective-keys">Keys: {[...keys].join(", ")}</p>}
			</article>
		</div>
	);
}

"use client";

import { X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useQuestDetails } from "../useQuestDetails";
import { getQuestDetailMaps } from "./quest-detail-markers";

const ObjectiveMap = dynamic(
	() => import("@/features/maps/explorer/quests/QuestObjectivesMap").then((module) => module.QuestObjectivesMap),
	{
		ssr: false,
		loading: () => (
			<p className="p-4" role="status">
				Loading map…
			</p>
		),
	},
);

export function QuestRowMap({ questId, onClose }: { questId: string; onClose: () => void }) {
	const { quests, pending, retry } = useQuestDetails([questId]);
	const quest = quests[0];
	const maps = quest ? getQuestDetailMaps(quest) : [];
	const [key, setKey] = useState<string | null>(null);
	const selected = maps.find((map) => map.key === key) ?? maps[0];
	const panel = useRef<HTMLElement>(null);
	useEffect(() => {
		if (!pending) panel.current?.scrollIntoView({ block: "nearest" });
	}, [pending, questId]);
	return (
		<section
			ref={panel}
			aria-label="Quest map preview"
			className="scroll-mb-2 border-b border-highlight/10 bg-surface-raised text-xs text-muted-foreground"
		>
			<div className="flex items-center gap-2 px-3 py-1.5">
				<div className="flex flex-1 flex-wrap items-center gap-1">
					{!quest &&
						(pending ? (
							<span role="status">Loading locations…</span>
						) : (
							<span role="alert">
								Locations unavailable.{" "}
								<button type="button" className="text-brand" onClick={retry}>
									Retry
								</button>
							</span>
						))}
					{quest && !selected && "No mapped locations available."}
					{maps.map((map) => (
						<button
							key={map.key}
							type="button"
							aria-pressed={selected.key === map.key}
							className="rounded px-2 py-1 hover:text-foreground aria-pressed:bg-brand/10 aria-pressed:text-brand"
							onClick={() => setKey(map.key)}
						>
							{map.name} · {map.locationCount}
						</button>
					))}
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label="Close map preview"
					className="rounded p-1 hover:bg-highlight/10 hover:text-foreground"
				>
					<X size={16} />
				</button>
			</div>
			{quest && selected && (
				<div className="relative isolate h-[clamp(240px,36dvh,400px)] overflow-hidden">
					<ObjectiveMap
						key={selected.key}
						quest={quest}
						mapKey={selected.key}
						hoveredObjectiveId={null}
						focusedObjectiveId={null}
						focusRequestKey={null}
						onObjectiveSelect={() => {}}
					/>
				</div>
			)}
		</section>
	);
}

"use client";

import { lazy, Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import { useModeRoute } from "@/lib/useModeRoute";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";
import { QuestMapContext, type QuestMapTarget } from "./QuestMapContext";
import { useQuestNavigation } from "./useQuestNavigation";
import { QuestDetailDrawer } from "./workspace/QuestDetailDrawer";

const StandaloneQuest = lazy(() => import("./StandaloneQuest"));

export function GlobalQuestDrawer() {
	const pathname = usePathname();
	const { mode, path } = useModeRoute();
	const scope = useProfileStorageScope(mode);
	if (path === "/quests" || path.startsWith("/quests/")) return null;
	// The explorer hosts this drawer so objective actions can target its live map.
	if (/^\/maps\/[^/]+\/?$/.test(path)) return null;
	return <QuestDrawerHost key={scope + pathname} />;
}

export function QuestDrawerHost({ mapForQuest }: { mapForQuest?: (id: string) => QuestMapTarget }) {
	const [id, setId] = useState<string | null>(null);
	useQuestNavigation(setId);
	if (!id) return null;
	const target = mapForQuest?.(id);
	const close = () => setId(null);
	return (
		<QuestMapContext.Provider
			value={
				target
					? {
							...target,
							show: (objectiveId) => {
								target.show(objectiveId);
								close();
							},
						}
					: null
			}
		>
			<StandaloneQuestDrawer id={id} onClose={close} />
		</QuestMapContext.Provider>
	);
}

export function StandaloneQuestDrawer({ id, onClose }: { id: string; onClose: () => void }) {
	return (
		<QuestDetailDrawer onClose={onClose}>
			<Suspense
				fallback={
					<div role="status" className="p-6 text-sm">
						Loading quest...
					</div>
				}
			>
				<StandaloneQuest questId={id} />
			</Suspense>
		</QuestDetailDrawer>
	);
}

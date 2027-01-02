"use client";

import { lazy, Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import { useModeRoute } from "@/lib/useModeRoute";
import { useProfileStorageScope } from "@/lib/seasons/useProfileStorageScope";
import { useQuestNavigation } from "./useQuestNavigation";
import { QuestDetailDrawer } from "./workspace/QuestDetailDrawer";

const StandaloneQuest = lazy(() => import("./StandaloneQuest"));

export function GlobalQuestDrawer() {
	const pathname = usePathname();
	const { mode, path } = useModeRoute();
	const scope = useProfileStorageScope(mode);
	if (path === "/quests" || path.startsWith("/quests/")) return null;
	return <DrawerHost key={scope + pathname} />;
}

function DrawerHost() {
	const [id, setId] = useState<string | null>(null);
	useQuestNavigation(setId);
	return id ? <StandaloneQuestDrawer id={id} onClose={() => setId(null)} /> : null;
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

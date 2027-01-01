"use client";

import { useMemo, type ReactNode } from "react";
import type { QuestSummary } from "@/types/quests";
import type { ItemSummary } from "@/types/items";
import { QuestActionsProvider } from "./QuestActionsContext";
import { QuestCascadeConfirmDialog } from "./components/QuestCascadeConfirmDialog";
import { QuestWorkspaceProvider } from "./workspace/QuestWorkspaceContext";
import { QuestWorkspace } from "./workspace/QuestWorkspace";
import { buildQuestDataIndex } from "./quest-data-index";
import { withFactionPrerequisite } from "@/lib/quests/quest-faction-prerequisites";
import { useUserStore } from "@/lib/stores/useUserStore";

interface QuestsClientPageProps {
	quests: QuestSummary[];
	notice?: ReactNode;
	itemById?: Readonly<Record<string, ItemSummary>>;
	devQuery: string | null;
	/** The routed detail pane (`/quests` prompt or `/quests/[questId]`). */
	children: ReactNode;
}

const NO_ITEMS: Readonly<Record<string, ItemSummary>> = {};

export function QuestsClientPage({
	quests: catalog,
	devQuery,
	notice,
	children,
	itemById = NO_ITEMS,
}: QuestsClientPageProps) {
	const faction = useUserStore((state) => state.questFaction);
	const quests = useMemo(() => catalog.map((q) => withFactionPrerequisite(q, faction)), [catalog, faction]);
	const questDataIndex = useMemo(() => buildQuestDataIndex(quests), [quests]);

	return (
		<QuestActionsProvider questDataIndex={questDataIndex} itemById={itemById}>
			<QuestWorkspaceProvider quests={quests} questDataIndex={questDataIndex} devQuery={devQuery}>
				<QuestWorkspace quests={quests} notice={notice}>
					{children}
				</QuestWorkspace>
			</QuestWorkspaceProvider>
			<QuestCascadeConfirmDialog />
		</QuestActionsProvider>
	);
}

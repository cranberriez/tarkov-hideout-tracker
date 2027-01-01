"use client";

import type { ReactNode } from "react";
import { QuestDetailsPane } from "./QuestDetailsPane";
import { QuestDataAlert } from "../QuestDataAlert";
import { QuestDetailLoading, QuestNotFound } from "./QuestSelectionPrompt";
import { useOptionalQuestWorkspace, useQuestWorkspace } from "./QuestWorkspaceContext";
import { useQuestDetails } from "../useQuestDetails";
import { QuestItemsProvider } from "../QuestActionsContext";
import type { QuestDetailData } from "@/lib/query/quest-details";
import type { TarkovJsonGameMode } from "@/lib/game-mode";

/** Show the server identity while the workspace is loading or unavailable. */
export function QuestDetailIdentity({ children }: { children: ReactNode }) {
	return useOptionalQuestWorkspace() ? null : <div className="container mx-auto px-6 py-4">{children}</div>;
}

/**
 * `/quests/[questId]` content. Loads only the selected quest and its item presentations;
 * direct visits hydrate that same cache entry from the server route.
 */
export function QuestDetailRoute({
	questId,
	fallbackData,
	fallbackMode,
}: {
	questId: string;
	fallbackData?: QuestDetailData | null;
	fallbackMode?: TarkovJsonGameMode;
}) {
	const workspace = useOptionalQuestWorkspace();
	if (!workspace) return null;
	return <QuestDetailContent questId={questId} fallbackData={fallbackData} fallbackMode={fallbackMode} />;
}

function QuestDetailContent({
	questId,
	fallbackData,
	fallbackMode,
}: {
	questId: string;
	fallbackData?: QuestDetailData | null;
	fallbackMode?: TarkovJsonGameMode;
}) {
	const { questsById } = useQuestWorkspace();
	const details = useQuestDetails([questId], questsById.has(questId), fallbackData, fallbackMode);
	if (!questsById.has(questId)) return <QuestNotFound />;
	return <QuestDetailResult details={details} questId={questId} />;
}

export function QuestDetailResult({
	details,
	questId,
	loadProgress,
	scoped,
}: {
	details: ReturnType<typeof useQuestDetails>;
	questId: string;
	loadProgress?: ReactNode;
	scoped?: boolean;
}) {
	const quest = details.quests[0];
	if (details.missingQuestIds.includes(questId)) {
		return <QuestNotFound message="This quest is not part of the loaded quest data for the current game mode." />;
	}
	if (!quest) {
		if (!details.error) return <QuestDetailLoading />;
		return (
			<div className="min-h-0 flex-1 overflow-y-auto p-4">
				<QuestDataAlert
					blocking
					title="Quest details unavailable"
					message="Retry loading this quest."
					busy={details.fetching}
					retry={details.retry}
				/>
			</div>
		);
	}
	const missing = details.unresolvedItemIds.length;
	return (
		<QuestItemsProvider itemById={Object.fromEntries(details.items.map((item) => [item.id, item]))}>
			{(details.error || missing > 0) && (
				<QuestDataAlert
					title="Quest data incomplete"
					message={
						missing
							? missing + " referenced item" + (missing === 1 ? " is" : "s are") + " unavailable."
							: "Some details or item previews could not be updated."
					}
					busy={details.fetching}
					retry={details.retry}
				/>
			)}
			<QuestDetailsPane key={quest.id} quest={quest} loadProgress={loadProgress} scoped={scoped} />
		</QuestItemsProvider>
	);
}

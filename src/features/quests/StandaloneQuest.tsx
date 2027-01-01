"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUserStore } from "@/lib/stores/useUserStore";
import { toTarkovJsonGameMode } from "@/lib/game-mode";
import { questWorkspacePageQueryOptions } from "@/lib/query/page-data";
import { expandQuestSummaries } from "@/lib/quests/quest-summary-payload";
import { toQuestSummary } from "@/lib/quests/quest-summary";
import { Button } from "@/components/ui/button";
import { useDevQuestQuery } from "./useDevQuestQuery";
import { useQuestDetails } from "./useQuestDetails";
import { QuestProviders } from "./QuestProviders";
import { QuestDetailResult } from "./workspace/QuestDetailRoute";
import { QuestNotFound } from "./workspace/QuestSelectionPrompt";
import { visibleForSeason } from "./workspace/quest-hub";

export default function StandaloneQuest({ questId }: { questId: string }) {
	const mode = useUserStore((state) => state.gameMode);
	const season = useUserStore((state) => state.selectedSeasonId);
	const devQuery = useDevQuestQuery();
	const details = useQuestDetails([questId]);
	const quest = details.quests[0];
	// Subscribe to an existing summary index without fetching it just to open the drawer.
	const index = useQuery({ ...questWorkspacePageQueryOptions(toTarkovJsonGameMode(mode), devQuery), enabled: false });
	const catalog = useMemo(() => expandQuestSummaries(index.data?.quests ?? []), [index.data]);
	const indexed = catalog.some((entry) => entry.id === questId);
	const quests = useMemo(() => (indexed ? catalog : quest ? [toQuestSummary(quest)] : []), [catalog, indexed, quest]);
	if (quest && !visibleForSeason(quest, mode === "KORD" ? season : null)) return <QuestNotFound />;
	const loadProgress = indexed ? undefined : (
		<Button disabled={index.isFetching} onClick={() => void index.refetch()}>
			{index.isFetching
				? "Loading progress..."
				: index.error
					? "Retry loading progress"
					: index.data
						? "Quest missing from index · Retry"
						: "Load progress & unlocks"}
		</Button>
	);
	const result = <QuestDetailResult details={details} questId={questId} loadProgress={loadProgress} />;
	if (!quest) return result;
	return (
		<QuestProviders quests={quests} devQuery={devQuery}>
			{() => result}
		</QuestProviders>
	);
}

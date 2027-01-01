"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useUserStore } from "@/lib/stores/useUserStore";
import { toTarkovJsonGameMode } from "@/lib/game-mode";
import { questProgressQueryOptions } from "@/lib/query/quest-progress";
import { questWorkspacePageQueryOptions } from "@/lib/query/page-data";
import { expandQuestProgress, expandQuestSummaries } from "@/lib/quests/quest-summary-payload";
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
	const visible = quest && visibleForSeason(quest, mode === "KORD" ? season : null);
	const version = details.catalogVersion;
	const catalog = useMemo(() => expandQuestSummaries(index.data?.quests ?? []), [index.data]);
	const indexed = (!version || index.data?.catalogVersion === version) && catalog.some((q) => q.id === questId);
	const progress = useQuery({
		...questProgressQueryOptions(toTarkovJsonGameMode(mode), questId, devQuery, version),
		enabled: !!visible && !indexed,
	});
	const quests = useMemo(() => {
		if (indexed) return catalog;
		if (!quest) return [];
		const root = toQuestSummary(quest);
		if (progress.data?.rows) return expandQuestProgress(progress.data.rows, root);
		return [root];
	}, [indexed, catalog, quest, progress.data]);
	if (quest && !visible) return <QuestNotFound />;
	const loadProgress =
		indexed || progress.data ? undefined : progress.isError ? (
			<Button onClick={() => void progress.refetch()}>Retry quest connections</Button>
		) : (
			<span role="status" className="text-xs text-muted-foreground">
				Checking quest connections...
			</span>
		);
	const result = (
		<QuestDetailResult details={details} questId={questId} loadProgress={loadProgress} scoped={!indexed} />
	);
	if (!quest) return result;
	return (
		<QuestProviders quests={quests} devQuery={devQuery}>
			{() => result}
		</QuestProviders>
	);
}

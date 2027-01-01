"use client";

import { useQuery } from "@tanstack/react-query";
import { QuestDataAlert } from "@/features/quests/QuestDataAlert";
import { QuestProviders } from "@/features/quests/QuestProviders";
import { useDevQuestQuery } from "@/features/quests/useDevQuestQuery";
import { QuestDetailRoute } from "@/features/quests/workspace/QuestDetailRoute";
import { QuestDetailLoading } from "@/features/quests/workspace/QuestSelectionPrompt";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { useGameDataEnabled } from "@/lib/query/game-data";
import { pageDataFromQuery, questWorkspacePageQueryOptions } from "@/lib/query/page-data";
import { expandQuestSummaries } from "@/lib/quests/quest-summary-payload";

export default function ChecklistQuestDetails({ mode, questId }: { mode: TarkovJsonGameMode; questId: string }) {
	const devQuery = useDevQuestQuery();
	const enabled = useGameDataEnabled(mode);
	const query = useQuery({ ...questWorkspacePageQueryOptions(mode, devQuery), enabled });
	const data = query.data ?? pageDataFromQuery(query.data, query.error, null);
	if (!enabled || query.isPending || query.isPlaceholderData) return <QuestDetailLoading />;

	const retry = () => void query.refetch();
	if (!data?.quests) {
		return (
			<QuestDataAlert
				blocking
				title="Quest index unavailable"
				message="The quest list could not load. Your saved progress is safe."
				retry={retry}
				busy={query.isFetching}
			/>
		);
	}

	return (
		<QuestProviders quests={expandQuestSummaries(data.quests)} devQuery={devQuery}>
			{() => (
				<>
					{query.error && (
						<QuestDataAlert
							title="Quest index update failed"
							message={query.data ? "Showing the last loaded quest list." : "Some quests may be missing."}
							retry={retry}
							busy={query.isFetching}
						/>
					)}
					<QuestDetailRoute questId={questId} />
				</>
			)}
		</QuestProviders>
	);
}

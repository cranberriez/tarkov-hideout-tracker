"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { DataLoadError, DataQueryRetryProvider, DataRefreshError } from "@/components/core/DataLoadError";
import { RouteLoader } from "@/components/core/RouteLoader";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { useGameDataEnabled, useUserStoreHydrated } from "@/lib/query/game-data";
import {
	pageDataFromQuery,
	questWorkspacePageQueryOptions,
	questPreviewItemsQueryOptions,
} from "@/lib/query/page-data";
import { expandQuestSummaries } from "@/lib/quests/quest-summary-payload";
import { QuestsClientPage } from "./QuestsClientPage";
import { useDevQuestQuery } from "./useDevQuestQuery";

export function QuestsQueryPage({ mode, children }: { mode: TarkovJsonGameMode; children: ReactNode }) {
	const devQuery = useDevQuestQuery();
	const hydrated = useUserStoreHydrated();
	const enabled = useGameDataEnabled(mode);
	const previews = useQuery({ ...questPreviewItemsQueryOptions(mode, devQuery), enabled });
	const previewData = pageDataFromQuery(previews.data, previews.error, null);
	const query = useQuery({
		...questWorkspacePageQueryOptions(mode, devQuery),
		enabled,
	});
	if (hydrated && !enabled)
		return (
			<>
				<RouteLoader page="quests" />
				{children}
			</>
		);
	const data = pageDataFromQuery(query.data, query.error, null);
	if ((!data && query.isPending) || (query.isPlaceholderData && query.isFetching))
		return (
			<>
				<RouteLoader page="quests" />
				{children}
			</>
		);
	if (!data?.quests)
		return (
			<DataQueryRetryProvider retry={() => void query.refetch()}>
				<main className="container mx-auto px-6 py-8">
					<DataLoadError
						title="Quest index is unavailable"
						messages={[data?.error ?? query.error?.message ?? "Quest index could not be loaded."]}
					/>
				</main>
				{children}
			</DataQueryRetryProvider>
		);
	return (
		<DataQueryRetryProvider
			retry={() => {
				void query.refetch();
				void previews.refetch();
			}}
		>
			{query.error && <DataRefreshError message="Updated quest index could not be loaded." />}
			{previews.error && <DataRefreshError message={previewData?.error ?? "Quest item previews unavailable."} />}
			<QuestsClientPage quests={expandQuestSummaries(data.quests)} devQuery={devQuery} itemById={previewData?.items}>
				{children}
			</QuestsClientPage>
		</DataQueryRetryProvider>
	);
}

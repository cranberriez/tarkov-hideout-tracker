"use client";

import { useQuery } from "@tanstack/react-query";
import { localPreview } from "@/lib/catalog/preview";
import { cacheQuestIndex } from "@/lib/query/quest-progress-cache";
import { useEffect, type ReactNode } from "react";
import { QuestDataAlert } from "./QuestDataAlert";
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
	const previewData = previews.data ?? pageDataFromQuery(previews.data, previews.error, null);
	const query = useQuery({
		...questWorkspacePageQueryOptions(mode, devQuery),
		enabled,
	});
	useEffect(() => {
		if (!localPreview && enabled && !devQuery && query.data && !query.isPlaceholderData)
			void cacheQuestIndex(mode, query.data);
	}, [enabled, devQuery, mode, query.data, query.isPlaceholderData]);
	if (hydrated && !enabled)
		return (
			<>
				<RouteLoader page="quests" />
				{children}
			</>
		);
	const data = query.data ?? pageDataFromQuery(query.data, query.error, null);
	if ((!data && query.isPending) || (query.isPlaceholderData && query.isFetching))
		return (
			<>
				<RouteLoader page="quests" />
				{children}
			</>
		);
	const indexFailed = !!query.error || !data?.quests;
	const previewsFailed = !!previews.error;
	const retry = () => {
		if (indexFailed) void query.refetch();
		if (previewsFailed) void previews.refetch();
	};
	const busy = (indexFailed && query.isFetching) || (previewsFailed && previews.isFetching);
	if (!data?.quests)
		return (
			<main className="container mx-auto min-w-0 overflow-y-auto px-4 py-8">
				<QuestDataAlert
					blocking
					title="Quest index unavailable"
					message="The quest list could not load. Your saved progress is safe."
					retry={retry}
					busy={busy}
				/>
				{children}
			</main>
		);
	const missing = previewData?.unresolvedItemIds?.length ?? 0;
	const notice =
		indexFailed || previewsFailed ? (
			<QuestDataAlert
				title={indexFailed ? "Quest index update failed" : "Item previews unavailable"}
				message={[
					indexFailed && (query.data ? "Showing the last loaded quest list." : "Some quests may be missing."),
					previewsFailed &&
						(previews.data
							? "Showing previously loaded item previews."
							: missing
								? missing + " item preview" + (missing === 1 ? " is" : "s are") + " missing."
								: "Some quest items may be missing."),
				]
					.filter(Boolean)
					.join(" ")}
				retry={retry}
				busy={busy}
			/>
		) : null;
	return (
		<QuestsClientPage
			notice={notice}
			quests={expandQuestSummaries(data.quests)}
			devQuery={devQuery}
			itemById={previewData?.items}
		>
			{children}
		</QuestsClientPage>
	);
}

"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useShallow } from "zustand/react/shallow";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import { useGameDataEnabled } from "@/lib/query/game-data";
import { questWorkspacePageQueryOptions } from "@/lib/query/page-data";
import { expandQuestSummaries } from "@/lib/quests/quest-summary-payload";
import { buildCompletedTraderTierQuestCounts } from "@/lib/quests/quest-trader-completion-gates";
import { useUserStore } from "@/lib/stores/useUserStore";
import { withFactionPrerequisite } from "@/lib/quests/quest-faction-prerequisites";
import { NO_QUEST_MAP_GROUP_KEY } from "../../../quests/quest-map-groups";
import { useDevQuestQuery } from "../../../quests/useDevQuestQuery";
import { useQuestDetails } from "../../../quests/useQuestDetails";
import { getQuestWorkspaceStatus } from "../../../quests/workspace/quest-workspace-utils";
import { visibleForSeason } from "../../../quests/workspace/quest-hub";
import { isQuestOnMap } from "../../../quests/quest-map-match";
import { buildQuestMarkers } from "./quest-map-markers";

/** Map quests supply markers. Fetch any-map records only while browsing or inspecting them. */
export function useMapQuests(mode: TarkovJsonGameMode, mapKey: string, open: boolean, includeAny: boolean) {
	const enabled = useGameDataEnabled(mode);
	const devQuery = useDevQuestQuery();
	// Observe a warm index for markers, but never start an index request from a closed panel.
	const index = useQuery({ ...questWorkspacePageQueryOptions(mode, devQuery), enabled: enabled && open });
	const profile = useUserStore(
		useShallow((state) => ({
			playerLevel: state.playerLevel,
			prestigeLevel: state.prestigeLevel,
			faction: state.questFaction,
			traderLoyaltyLevels: state.questTraderLoyaltyLevels,
			fenceReputation: state.questFenceReputation,
			extraTaskCounts: state.extraTaskCounts,
			completedQuests: state.completedQuests,
			failedQuests: state.failedQuests,
		})),
	);
	const ignored = useUserStore((state) => state.ignoredQuests);
	const visited = useUserStore((state) => state.completedQuestObjectives);

	const season = useUserStore((s) => (mode === "pvp-season" ? s.selectedSeasonId : null));
	const summaries = enabled ? index.data?.quests : undefined;
	const catalog = useMemo(
		() => expandQuestSummaries(summaries ?? []).map((q) => withFactionPrerequisite(q, profile.faction)),
		[summaries, profile.faction],
	);
	const { active, any } = useMemo(() => {
		const byId = new Map(catalog.map((quest) => [quest.id, quest]));
		const completedCounts = buildCompletedTraderTierQuestCounts(
			catalog,
			profile.completedQuests,
			profile.extraTaskCounts,
		);
		const available = catalog.filter(
			(quest) =>
				visibleForSeason(quest, season) &&
				!ignored[quest.id] &&
				getQuestWorkspaceStatus(quest, profile, byId, completedCounts).status === "active",
		);
		return {
			active: available.filter((q) => isQuestOnMap(q, mapKey)),
			any: available.filter((q) => isQuestOnMap(q, NO_QUEST_MAP_GROUP_KEY)),
		};
	}, [catalog, ignored, mapKey, profile, season]);
	const details = useQuestDetails([...active, ...(open && includeAny ? any : [])].map((q) => q.id));
	const markers = useMemo(
		() =>
			buildQuestMarkers(
				details.quests.filter((q) => isQuestOnMap(q, mapKey)),
				mapKey,
				visited,
			),
		[details.quests, mapKey, visited],
	);

	return {
		/** Active quest summaries tied to this map, in prerequisite order. */
		active,
		any,
		catalog,
		devQuery,
		/** Loaded full records, by id. */
		detailsById: useMemo(() => new Map(details.quests.map((quest) => [quest.id, quest])), [details.quests]),
		items: details.items,
		markers,
		pending: (enabled && index.isPending) || details.pending,
		error:
			index.error?.message ??
			index.data?.error ??
			details.error ??
			(details.missingQuestIds.length
				? "Missing quests: " + details.missingQuestIds.join(", ")
				: details.unresolvedItemIds.length
					? "Missing items: " + details.unresolvedItemIds.join(", ")
					: null),
		retry: () => {
			void index.refetch();
			details.retry();
		},
	};
}

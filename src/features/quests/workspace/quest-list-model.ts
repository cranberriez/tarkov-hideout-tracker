import { getQuestMapGroupsForQuest } from "../quest-map-groups";
import type { QuestWorkspaceQuest } from "@/types/quests";
import type { QuestSortMode } from "@/lib/stores/useUserStore";
import { getQuestTraderTabLoyaltyLevel } from "../../../lib/quests/quest-trader-completion-gates";
import { isEssentialQuest } from "../../../lib/quests/quest-series";
import { buildQuestUnlockImpactMap, sortQuestsForQuestView } from "../quest-sorting";
import { buildEssentialQuestSeries, type QuestWorkspaceStatusInfo } from "./quest-workspace-utils";

export type QuestListEntry =
	{ kind: "quest"; questId: string } | QuestListGroup | QuestListEssentialCategory | QuestListEssentialSeries;

export interface QuestListGroup {
	kind: "group";
	id: string;
	label: string;
	count: number;
	image?: string | null;
	progress?: { completed: number; total: number };
	nested?: boolean;
	loyaltyLevel?: number;
	entries: QuestListEntry[];
}

export interface QuestListEssentialCategory {
	kind: "essential-category";
	id: string;
	count: number;
	entries: QuestListEntry[];
}

export interface QuestListEssentialSeries {
	kind: "essential-series";
	id: string;
	title: string;
	questIds: string[];
	activeQuestIds: string[];
}

export interface QuestListModel {
	entries: QuestListEntry[];
	questCount: number;
}

export interface BuildQuestListModelOptions {
	quests: QuestWorkspaceQuest[];
	allQuests: QuestWorkspaceQuest[];
	statusByQuestId: ReadonlyMap<string, QuestWorkspaceStatusInfo>;
	groupByMap?: boolean;
	groupByTrader: boolean;
	groupByLoyaltyLevel: boolean;
}

export interface BuildSortedQuestListModelOptions extends BuildQuestListModelOptions {
	sortMode: QuestSortMode;
	questOrderById?: ReadonlyMap<string, number>;
	unlockImpactById?: ReadonlyMap<string, number>;
}

export function filterEssentialQuests(quests: QuestWorkspaceQuest[], visibility: "all" | "hide" | "only") {
	return visibility === "all" ? quests : quests.filter((q) => isEssentialQuest(q.id) === (visibility === "only"));
}

export function buildSortedQuestListModel({
	quests,
	allQuests,
	statusByQuestId,
	groupByMap,
	groupByTrader,
	groupByLoyaltyLevel,
	sortMode,
	questOrderById = new Map(allQuests.map((quest, index) => [quest.id, index])),
	unlockImpactById = buildQuestUnlockImpactMap(allQuests),
}: BuildSortedQuestListModelOptions): QuestListModel {
	return buildQuestListModel({
		quests: sortQuestsForQuestView(quests, sortMode, new Map(questOrderById), new Map(unlockImpactById)),
		allQuests,
		statusByQuestId,
		groupByMap,
		groupByTrader,
		groupByLoyaltyLevel,
	});
}

export function buildQuestListModel({
	quests,
	allQuests,
	statusByQuestId,
	groupByMap,
	groupByTrader,
	groupByLoyaltyLevel,
}: BuildQuestListModelOptions): QuestListModel {
	const progressByTrader = new Map<string, { completed: number; total: number }>();
	if (groupByTrader)
		for (const q of allQuests) {
			const status = statusByQuestId.get(q.id);
			if (q.removed || status?.reasons.some((r) => r.kind === "faction" && q.factionName !== "Any")) continue;
			const progress = progressByTrader.get(q.trader.id) ?? { completed: 0, total: 0 };
			progress.total++;
			if (status?.status === "completed") progress.completed++;
			progressByTrader.set(q.trader.id, progress);
		}
	const essentialSeries = buildEssentialQuestSeries(allQuests.filter((quest) => isEssentialQuest(quest.id)));
	const essentialSeriesByQuestId = new Map<string, (typeof essentialSeries)[number]>();
	for (const series of essentialSeries) {
		for (const questId of series.questIds) essentialSeriesByQuestId.set(questId, series);
	}

	const buildEssentialCategory = (
		essentialQuests: QuestWorkspaceQuest[],
		parentId: string,
	): QuestListEssentialCategory | null => {
		if (essentialQuests.length === 0) return null;

		const questsBySeriesId = new Map<string, QuestWorkspaceQuest[]>();
		const ungroupedQuests: QuestWorkspaceQuest[] = [];
		for (const quest of essentialQuests) {
			const series = essentialSeriesByQuestId.get(quest.id);
			if (!series) {
				ungroupedQuests.push(quest);
				continue;
			}
			questsBySeriesId.set(series.id, [...(questsBySeriesId.get(series.id) ?? []), quest]);
		}

		const entries: QuestListEntry[] = [];
		for (const series of essentialSeries) {
			const visibleSeriesQuests = questsBySeriesId.get(series.id);
			if (!visibleSeriesQuests) continue;

			const visibleQuestIds = new Set(visibleSeriesQuests.map((quest) => quest.id));
			const questIds = series.questIds.filter((questId) => visibleQuestIds.has(questId));
			entries.push({
				kind: "essential-series",
				id: `${parentId}:essential-series:${series.id}`,
				title: series.title,
				questIds,
				activeQuestIds: questIds.filter((questId) => statusByQuestId.get(questId)?.status === "active"),
			});
		}
		entries.push(...ungroupedQuests.map(toQuestEntry));

		return {
			kind: "essential-category",
			id: `${parentId}:essential`,
			count: essentialQuests.length,
			entries,
		};
	};

	const buildRowsWithEssential = (groupQuests: QuestWorkspaceQuest[], parentId: string) => {
		const regularEntries = groupQuests.filter((quest) => !isEssentialQuest(quest.id)).map(toQuestEntry);
		const category = buildEssentialCategory(
			groupQuests.filter((quest) => isEssentialQuest(quest.id)),
			parentId,
		);
		return category ? [...regularEntries, category] : regularEntries;
	};

	const buildLoyaltyGroups = (groupQuests: QuestWorkspaceQuest[], parentId = "all") => {
		const groups = new Map<number | "essential", QuestWorkspaceQuest[]>();
		for (const quest of groupQuests) {
			const key = isEssentialQuest(quest.id) ? "essential" : getQuestTraderTabLoyaltyLevel(quest);
			groups.set(key, [...(groups.get(key) ?? []), quest]);
		}

		return [...groups.entries()]
			.sort(([left], [right]) => {
				if (left === "essential") return 1;
				if (right === "essential") return -1;
				return left - right;
			})
			.flatMap<QuestListEntry>(([key, loyaltyQuests]) => {
				const id = `${parentId}:loyalty-level:${key}`;
				if (key === "essential") {
					const category = buildEssentialCategory(loyaltyQuests, id);
					return category ? [category] : [];
				}
				return [
					{
						kind: "group",
						id,
						label: `Loyalty level ${key}`,
						loyaltyLevel: key,
						count: loyaltyQuests.length,
						nested: true,
						entries: loyaltyQuests.map(toQuestEntry),
					},
				];
			});
	};

	function buildGroups(rows: QuestWorkspaceQuest[], prefix: string): QuestListEntry[] {
		let entries: QuestListEntry[];
		if (groupByTrader) {
			const traders = new Map<string, QuestWorkspaceQuest[]>();
			for (const quest of rows) {
				traders.set(quest.trader.id, [...(traders.get(quest.trader.id) ?? []), quest]);
			}
			entries = [...traders.entries()].map(([traderId, traderQuests]) => {
				const trader = traderQuests[0].trader;
				const id = prefix + `trader:${traderId}`;
				return {
					kind: "group",
					id,
					label: trader.name,
					count: traderQuests.length,
					progress: progressByTrader.get(traderId),
					image: trader.image4xLink ?? trader.imageLink,
					entries: groupByLoyaltyLevel
						? buildLoyaltyGroups(traderQuests, id)
						: buildRowsWithEssential(traderQuests, id),
				};
			});
		} else if (groupByLoyaltyLevel) {
			entries = buildLoyaltyGroups(rows, prefix + "all");
		} else {
			entries = buildRowsWithEssential(rows, prefix + "all");
		}

		return entries;
	}
	if (!groupByMap) return { entries: buildGroups(quests, ""), questCount: quests.length };
	// A multi-map quest has a single selection anchor. The raid maps tab lists it under every destination.
	const buckets = new Map<string, { label: string; rows: QuestWorkspaceQuest[] }>();
	for (const quest of quests) {
		const maps = getQuestMapGroupsForQuest(quest);
		const { key, name } = maps.length === 1 ? maps[0] : { key: "multi", name: "Multiple maps" };
		const bucket = buckets.get(key) ?? { label: name, rows: [] };
		bucket.rows.push(quest);
		buckets.set(key, bucket);
	}
	return {
		questCount: quests.length,
		entries: [...buckets]
			.sort(([, a], [, b]) => a.label.localeCompare(b.label))
			.map(([key, { label, rows }]) => ({
				kind: "group",
				id: "map:" + key,
				label,
				count: rows.length,
				entries: buildGroups(rows, "map:" + key + ":"),
			})),
	};
}

function toQuestEntry(quest: QuestWorkspaceQuest): QuestListEntry {
	return { kind: "quest", questId: quest.id };
}

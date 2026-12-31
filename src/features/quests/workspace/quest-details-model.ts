import {
	getTraderTierCompletionGate,
	type TraderTierCompletionGate,
} from "../../../lib/quests/quest-trader-completion-gates";
import { isEssentialQuest } from "../../../lib/quests/quest-series";
import { formatQuestUnlockTiming } from "../../../lib/quests/quest-relations";
import type { FullQuest, QuestOtherRequirement, QuestWorkspaceQuest } from "@/types/quests";
import { formatQuestMapSummary, type QuestMapGroup } from "../quest-map-groups";
import type { QuestBranchLine } from "./quest-branch-graph";
import { getQuestDetailMaps } from "./quest-detail-markers";
import { buildObjectivePresentation } from "./quest-objective-presentation";

export interface QuestDetailMapData {
	questId: string;
	maps: ReturnType<typeof getQuestDetailMaps>;
}

interface BuildQuestDetailsModelOptions {
	quest: FullQuest;
	questsById: ReadonlyMap<string, QuestWorkspaceQuest>;
	leadsToQuestIds: readonly string[];
	maps: readonly QuestMapGroup[];
	branchLines: readonly QuestBranchLine[];
	multipleChoiceQuestIds: readonly string[];
}

export function buildQuestDetailMapData(quest: FullQuest): QuestDetailMapData {
	return { questId: quest.id, maps: getQuestDetailMaps(quest) };
}

export function buildQuestDetailsModel({
	quest,
	questsById,
	leadsToQuestIds,
	maps,
	branchLines,
	multipleChoiceQuestIds,
}: BuildQuestDetailsModelOptions) {
	const essential = isEssentialQuest(quest.id);
	const traderTierCompletionGates = quest.otherRequirements
		.map(getTraderTierCompletionGate)
		.filter((gate): gate is TraderTierCompletionGate => gate !== null);
	const unknownOtherRequirements = quest.otherRequirements.filter(
		(requirement) => !getTraderTierCompletionGate(requirement),
	);
	const leadsTo = leadsToQuestIds.flatMap((id) => {
		const nextQuest = questsById.get(id);
		if (!nextQuest) return [];
		const requirement = nextQuest.taskRequirements.find((entry) => entry.task.id === quest.id);
		return [{ quest: nextQuest, timing: formatQuestUnlockTiming(requirement?.status ?? []) }];
	});
	const hasRequirements =
		(quest.minPlayerLevel ?? 0) > 0 ||
		(!!quest.factionName && quest.factionName !== "Any") ||
		!!quest.requiredPrestige ||
		quest.traderRequirements.length > 0 ||
		quest.otherRequirements.length > 0 ||
		quest.taskRequirements.length > 0;
	const hasFailureDetails =
		(quest.failureTraderStandingRewards?.length ?? 0) > 0 || (quest.failConditions?.length ?? 0) > 0;

	return {
		essential,
		traderImage: quest.trader.image4xLink ?? quest.trader.imageLink,
		locationLabel: formatQuestMapSummary(quest, maps),
		hasHeaderMetadata: !!quest.requiredPrestige || !!quest.kappaRequired || !!quest.lightkeeperRequired,
		hasRequirements,
		hasFailureDetails,
		detailColumnCount: Number(hasRequirements) + Number(leadsTo.length > 0) + Number(hasFailureDetails),
		leadsTo,
		traderTierCompletionGates,
		unknownOtherRequirements,
		objectivePresentation: buildObjectivePresentation(quest.objectives),
		visualizerLines: [...branchLines].sort(
			(left, right) => Number(left.kind === "special") - Number(right.kind === "special"),
		),
		multipleChoiceQuests: multipleChoiceQuestIds.flatMap((id) => questsById.get(id) ?? []),
		mapData: buildQuestDetailMapData(quest),
	};
}

export function compareRequirementValue(current: number, method: string, required: number) {
	switch (method.trim()) {
		case ">":
			return current > required;
		case "<":
			return current < required;
		case "<=":
			return current <= required;
		case "=":
		case "==":
		case "===":
			return current === required;
		case "!=":
		case "!==":
			return current !== required;
		default:
			return current >= required;
	}
}

export function isTaskRequirementSatisfied(statuses: string[], completed: boolean, failed: boolean, active = false) {
	const normalized = statuses.map((status) => status.trim().toLowerCase());
	if (normalized.includes("active")) return active || completed || failed;
	const allowsFailure = normalized.includes("fail") || normalized.includes("failed");
	const allowsCompletion = normalized.some((status) => ["success", "complete", "completed"].includes(status));
	return (allowsFailure && failed) || ((allowsCompletion || !allowsFailure) && completed);
}

export function formatOtherRequirementDetails(requirement: QuestOtherRequirement) {
	const knownKeys = new Set(["id", "type", "requirementType"]);
	return Object.entries(requirement)
		.filter(([key, value]) => !knownKeys.has(key) && value != null)
		.map(([key, value]) => `${humanize(key)}: ${formatUnknownValue(value)}`)
		.join(" · ");
}

export function humanize(value: string) {
	return value
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.replace(/[_-]+/g, " ")
		.replace(/^./, (character) => character.toUpperCase());
}

function formatUnknownValue(value: unknown): string {
	if (Array.isArray(value)) return value.map(formatUnknownValue).join(", ");
	if (typeof value === "object" && value !== null)
		return Object.entries(value)
			.map(([key, nested]) => `${humanize(key)} ${formatUnknownValue(nested)}`)
			.join(", ");
	return String(value);
}

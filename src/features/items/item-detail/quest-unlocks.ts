import {
	buildQuestAvailabilityMap,
	isQuestRequirementSatisfied,
	type QuestAvailabilityProfile,
	type QuestAvailabilityQuest,
} from "../../../lib/quests/quest-availability";
import { withFactionPrerequisite, factionAlternatives } from "../../../lib/quests/quest-faction-prerequisites";
import { statusIncludesActive, statusIncludesComplete, statusIncludesFailed } from "../../../lib/quests/quest-failures";
import {
	formatQuestTraderGate,
	getQuestTraderGateType,
	questTraderRequirementMatchesProfile,
} from "../../../lib/quests/quest-trader-gates";
import {
	buildCompletedTraderTierQuestCounts,
	completionMembers,
	eligibleTraderTierQuests,
	questCompletionProgress,
	getQuestCompletionGates,
} from "../../../lib/quests/quest-trader-completion-gates";
import { hasDisplayQuestLevel } from "../../../lib/quests/quest-display";

export type QuestUnlock = {
	label: string;
	met: boolean;
	detail?: string;
	members?: ReturnType<typeof completionMembers>;
};

export function createQuestUnlockLookup(quests: QuestAvailabilityQuest[], profile: QuestAvailabilityProfile) {
	const byId = buildQuestAvailabilityMap(quests);
	const counts = buildCompletedTraderTierQuestCounts(quests, profile.completedQuests, profile.extraTaskCounts);
	return (id: string): QuestUnlock[] => {
		const source = byId.get(id);
		if (!source) return [];
		const quest = withFactionPrerequisite(source, profile.faction);
		const result: QuestUnlock[] = [];
		for (const gate of quest.traderRequirements) {
			const type = getQuestTraderGateType(gate);
			if (type === "unknown" || (type === "reputation" && gate.trader.normalizedName !== "fence")) continue;
			const ownLevel = type === "level" && gate.trader.id === quest.trader.id;
			result.push({
				label: ownLevel ? `LL${gate.value}` : formatQuestTraderGate(gate),
				met: questTraderRequirementMatchesProfile(gate, profile),
				detail:
					type === "level"
						? `Current LL${profile.traderLoyaltyLevels[gate.trader.id] ?? 1}`
						: `Current reputation ${profile.fenceReputation}`,
			});
		}
		if (hasDisplayQuestLevel(quest.minPlayerLevel)) {
			result.push({
				label: `LVL ${quest.minPlayerLevel}`,
				met: profile.playerLevel >= quest.minPlayerLevel,
				detail: `Current level ${profile.playerLevel}`,
			});
		}
		const prestige = quest.requiredPrestige?.prestigeLevel;
		if (prestige) result.push({ label: `Prestige ${prestige}`, met: profile.prestigeLevel >= prestige });
		for (const gate of getQuestCompletionGates(quest.otherRequirements)) {
			const { progress, met } = questCompletionProgress(gate, counts, profile.completedQuests, byId);
			const trader = !gate.trader || gate.trader === quest.trader.name ? "" : gate.trader + " ";
			const tier = gate.tier ? "LL" + gate.tier + " " : "eligible ";
			const ids = gate.questIds ?? eligibleTraderTierQuests(quests, gate).map((q) => q.id);
			result.push({
				label: progress + " " + trader + tier + "quests done",
				met,
				members: completionMembers(ids, byId, profile.completedQuests),
			});
		}
		if (factionAlternatives(quest)) result.push({ label: "Choose a faction", met: false });
		for (const req of quest.taskRequirements) {
			const action = statusIncludesActive(req.status)
				? "Start"
				: statusIncludesComplete(req.status)
					? "Complete"
					: statusIncludesFailed(req.status)
						? "Fail"
						: req.status.join(" or ");
			result.push({
				label: `${action} ${byId.get(req.task.id)?.name || req.task.name || req.task.id}`,
				met: isQuestRequirementSatisfied(req, profile, byId, new Set([id]), counts),
			});
		}
		return result;
	};
}

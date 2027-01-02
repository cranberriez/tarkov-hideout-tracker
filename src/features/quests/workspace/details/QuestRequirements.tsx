"use client";

import { QuestCompletionList } from "../../QuestCompletionList";
import { useUserStore } from "@/lib/stores/useUserStore";
import { factionAlternatives } from "@/lib/quests/quest-faction-prerequisites";
import { entityLinkClassName } from "@/components/entities/entity-preview";
import { QuestLink } from "@/components/entities/quest-link";
import { SectionLabel } from "@/components/ui/detail-section";
import { RequirementRow } from "@/components/ui/requirement";
import { formatQuestTraderGate, getQuestTraderGateType } from "@/lib/quests/quest-trader-gates";
import {
	buildCompletedTraderTierQuestCounts,
	completionMembers,
	eligibleTraderTierQuests,
	questCompletionProgress,
} from "@/lib/quests/quest-trader-completion-gates";
import { formatTaskRequirementStatus } from "@/lib/quests/quest-relations";
import type { FullQuest, QuestWorkspaceQuest } from "@/types/quests";
import {
	compareRequirementValue,
	formatOtherRequirementDetails,
	humanize,
	isTaskRequirementSatisfied,
	type buildQuestDetailsModel,
} from "../quest-details-model";

import type { QuestWorkspaceStatusInfo } from "../quest-workspace-utils";

type QuestDetailsModel = ReturnType<typeof buildQuestDetailsModel>;

/** Gates and prerequisites. Satisfaction comes from the existing quest-rule helpers. */
export function QuestRequirements({
	quest,
	hasIndex = true,
	statusByQuestId,
	quests,
	playerLevel,
	prestigeLevel,
	faction,
	traderLoyaltyLevels,
	fenceReputation,
	completedQuests,
	failedQuests,
	traderTierCompletionGates,
	unknownOtherRequirements,
	questsById,
}: {
	quest: FullQuest;
	hasIndex?: boolean;
	statusByQuestId: ReadonlyMap<string, QuestWorkspaceStatusInfo>;
	quests: readonly QuestWorkspaceQuest[];
	playerLevel: number;
	prestigeLevel: number;
	faction: string | null;
	traderLoyaltyLevels: Record<string, number>;
	fenceReputation: number;
	completedQuests: Record<string, boolean>;
	failedQuests: Record<string, boolean>;
	traderTierCompletionGates: QuestDetailsModel["traderTierCompletionGates"];
	unknownOtherRequirements: QuestDetailsModel["unknownOtherRequirements"];
	questsById: ReadonlyMap<string, QuestWorkspaceQuest>;
}) {
	const extraTaskCounts = useUserStore((state) => state.extraTaskCounts);
	const counts = traderTierCompletionGates.some((gate) => !gate.questIds)
		? buildCompletedTraderTierQuestCounts(quests, completedQuests, extraTaskCounts)
		: new Map<string, number>();
	const untar = useUserStore((state) => state.gameMode === "KORD" && state.selectedSeasonId === "season-2");
	return (
		<section className="min-w-[16rem] flex-[1_1_18rem]">
			<SectionLabel>Requirements</SectionLabel>
			<div className="space-y-2.5 text-sm">
				{(quest.minPlayerLevel ?? 0) > 0 && (
					<RequirementRow satisfied={playerLevel >= (quest.minPlayerLevel ?? 0)} label="Player level">
						Level {quest.minPlayerLevel}
					</RequirementRow>
				)}
				{quest.factionName && quest.factionName !== "Any" && (
					<RequirementRow satisfied={faction ? faction === quest.factionName : null} label="Faction">
						{quest.factionName}
					</RequirementRow>
				)}
				{quest.requiredPrestige && (
					<RequirementRow satisfied={prestigeLevel >= quest.requiredPrestige.prestigeLevel} label="Prestige">
						Level {quest.requiredPrestige.prestigeLevel}
					</RequirementRow>
				)}
				{quest.traderRequirements.map((requirement) => {
					const gateType = getQuestTraderGateType(requirement);
					const isFence =
						requirement.trader.normalizedName === "fence" || requirement.trader.name.toLowerCase() === "fence";
					const currentValue =
						gateType === "level"
							? (traderLoyaltyLevels[requirement.trader.id] ?? 1)
							: gateType === "reputation" && isFence
								? fenceReputation
								: null;
					return (
						<RequirementRow
							key={requirement.id}
							satisfied={
								currentValue == null
									? null
									: compareRequirementValue(currentValue, requirement.compareMethod, requirement.value)
							}
							label="Trader"
						>
							{formatQuestTraderGate(requirement)}
						</RequirementRow>
					);
				})}
				{traderTierCompletionGates.map((gate, index) => {
					const key = gate.variableId + "-" + index;
					const label = gate.tier ? gate.trader + " LL" + gate.tier + " quests" : "Eligible quests";
					if (!hasIndex)
						return (
							<RequirementRow key={key} satisfied={null} label={label}>
								{Number.isFinite(gate.requiredCount)
									? gate.compareMethod + " " + gate.requiredCount
									: "Pool unavailable"}
							</RequirementRow>
						);
					const { progress, met, valid } = questCompletionProgress(gate, counts, completedQuests, questsById);
					const ids = gate.questIds ?? eligibleTraderTierQuests(quests, gate).map((q) => q.id);
					const members = completionMembers(ids, questsById, completedQuests);
					return (
						<div key={key}>
							<QuestCompletionList members={members}>
								<RequirementRow satisfied={met} label={label}>
									{valid ? progress + " completed" : "Pool unavailable"}
								</RequirementRow>
							</QuestCompletionList>
							{untar && !gate.questIds && (
								<label className="ml-2 text-xs text-muted-foreground">
									Unlisted UNTAR tasks{" "}
									<input
										type="number"
										min={0}
										step={1}
										className="w-14 rounded border border-border-color bg-transparent px-1 text-foreground"
										value={extraTaskCounts?.[gate.variableId] ?? 0}
										onChange={(event) => {
											const count = Number(event.target.value);
											if (Number.isSafeInteger(count) && count >= 0)
												useUserStore
													.getState()
													.applyProfilePatch({ extraTaskCounts: { ...extraTaskCounts, [gate.variableId]: count } });
										}}
									/>
								</label>
							)}
						</div>
					);
				})}
				{unknownOtherRequirements.map((requirement, index) => (
					<RequirementRow
						key={requirement.id ?? `${requirement.type}-${index}`}
						satisfied={null}
						label={humanize(requirement.requirementType || requirement.type || "Other")}
					>
						{formatOtherRequirementDetails(requirement) || "Required"}
					</RequirementRow>
				))}
				{factionAlternatives(quest)?.map((branch) => (
					<RequirementRow
						key={branch.faction}
						label={
							(branch.faction === faction ? branch.faction + " · Your branch" : branch.faction + " only") +
							(branch.status === "active" ? " · Accept" : "")
						}
						satisfied={
							branch.faction !== faction ||
							(!hasIndex &&
								branch.status === "active" &&
								!completedQuests[branch.task.id] &&
								!failedQuests[branch.task.id])
								? null
								: isTaskRequirementSatisfied(
										[branch.status],
										!!completedQuests[branch.task.id],
										!!failedQuests[branch.task.id],
										statusByQuestId.get(branch.task.id)?.status === "active",
									)
						}
					>
						<QuestLink
							questId={branch.task.id}
							quest={questsById.get(branch.task.id)}
							name={branch.task.name}
							className={entityLinkClassName}
						/>
					</RequirementRow>
				))}
				{quest.taskRequirements.map((requirement) => (
					<RequirementRow
						key={requirement.task.id}
						satisfied={
							!hasIndex &&
							requirement.status.some((s) => s.toLowerCase() === "active") &&
							!completedQuests[requirement.task.id] &&
							!failedQuests[requirement.task.id]
								? null
								: isTaskRequirementSatisfied(
										requirement.status,
										!!completedQuests[requirement.task.id],
										!!failedQuests[requirement.task.id],
										statusByQuestId.get(requirement.task.id)?.status === "active",
									)
						}
						label={formatTaskRequirementStatus(requirement.status)}
					>
						<QuestLink
							questId={requirement.task.id}
							quest={questsById.get(requirement.task.id)}
							name={requirement.task.name}
							className={entityLinkClassName}
						/>
					</RequirementRow>
				))}
			</div>
		</section>
	);
}

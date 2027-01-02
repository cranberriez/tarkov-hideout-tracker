import type { QuestProgressRow } from "../../types/quest-workspace";
import { expandQuestProgress } from "./quest-summary-payload";
import { factionAlternatives } from "./quest-faction-prerequisites";
import {
	buildMultipleChoiceQuestGroups,
	buildQuestFailureMap,
	statusIncludesActive,
	statusRequiresCompletion,
} from "./quest-failures";
import { getQuestCompletionGates, questCompletionTierKey, traderTierCountKey } from "./quest-trader-completion-gates";

/** Public metadata only. Neither completed IDs nor the player's faction leave the browser. */
export function selectQuestProgress(rows: QuestProgressRow[], id: string): QuestProgressRow[] | null {
	const quests = expandQuestProgress(rows);
	const byId = new Map(quests.map((q) => [q.id, q]));
	const root = byId.get(id);
	if (!root) return null;
	const included = new Set([id]);
	const dependents = new Map<string, string[]>();
	const failures = buildQuestFailureMap(quests);
	const requiredTiers = new Set<string>();
	// Include both possible faction edges. The profile selects one in QuestProviders.
	function edges(q: (typeof quests)[number]) {
		return (
			factionAlternatives(q)?.map((branch) => ({ task: branch.task, status: [branch.status] })) ?? q.taskRequirements
		);
	}
	for (const q of quests) {
		for (const edge of edges(q)) {
			if (edge.task.id === id) included.add(q.id);
			if (!statusRequiresCompletion(edge.status)) continue;
			const children = dependents.get(edge.task.id) ?? [];
			children.push(q.id);
			dependents.set(edge.task.id, children);
		}
	}
	// Completion follows ancestors, undo follows descendants. Never fan back out into sibling chains.
	const undo = new Set([id]);
	for (const current of undo) {
		for (const child of dependents.get(current) ?? []) undo.add(child);
	}
	for (const child of undo) included.add(child);
	const complete = new Set([id]);
	for (const current of complete) {
		const q = byId.get(current);
		if (!q) continue;
		included.add(current);
		for (const failed of failures.get(current) ?? []) included.add(failed);
		for (const edge of edges(q)) if (statusRequiresCompletion(edge.status)) complete.add(edge.task.id);
	}
	// Ordinary prerequisites only need local flags. Active prerequisites need their own gates.
	const active = new Set([id]);
	for (const current of active) {
		const q = byId.get(current);
		if (!q) continue;
		included.add(current);
		for (const gate of getQuestCompletionGates(q.otherRequirements)) {
			if (gate.questIds) {
				for (const member of gate.questIds) included.add(member);
			} else requiredTiers.add(traderTierCountKey(gate));
		}
		for (const edge of edges(q)) if (statusIncludesActive(edge.status)) active.add(edge.task.id);
	}
	// Keep the entire mutual-failure component. Truncating a non-clique can invent a choice group.
	const mutual = new Set([id]);
	for (const current of mutual) {
		for (const other of failures.get(current) ?? []) {
			if (failures.get(other)?.includes(current)) mutual.add(other);
		}
	}
	for (const member of mutual) included.add(member);
	for (const choice of buildMultipleChoiceQuestGroups(quests).get(id) ?? []) included.add(choice);
	for (const condition of root.failConditions ?? []) if ("task" in condition) included.add(condition.task.id);
	if (requiredTiers.size) for (const q of quests) if (requiredTiers.has(questCompletionTierKey(q))) included.add(q.id);
	return rows.filter((q) => included.has(q.id)).map(compactProgressRow);
}
export function compactProgressRow(q: QuestProgressRow): QuestProgressRow {
	return {
		id: q.id,
		name: q.name,
		normalizedName: q.normalizedName,
		traderId: q.traderId,
		taskRequirements: q.taskRequirements,
		failConditions: q.failConditions,
		traderRequirements: q.traderRequirements,
		otherRequirements: q.otherRequirements,
		minPlayerLevel: q.minPlayerLevel,
		requiredPrestige: q.requiredPrestige,
		factionName: q.factionName,
		removed: q.removed,
		map: q.map,
	};
}

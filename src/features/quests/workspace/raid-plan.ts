import type { QuestWorkspaceQuest, QuestItemNeed } from "@/types/quests";
import { raidObjectives } from "../../../lib/quests/quest-summary";
import { getQuestMapGroupKey } from "../quest-map-groups";

export type RaidSupply = QuestItemNeed & { quests: { id: string; name: string }[] };
export type RaidTask = {
	quest: QuestWorkspaceQuest;
	id: string;
	description: string;
	count: number;
	optional: boolean;
};
export type RaidSection = { label: string; tasks: RaidTask[] };
export type RaidBucket = { questIds: Set<string>; sections: Map<string, RaidSection> };

const combatGroups = ["Scavs", "PMCs", "Bosses & guards", "Other combat"];
export function isCombat(label: string) {
	return combatGroups.includes(label);
}

// The workspace index contains translated objective text, without the full target records.
// Match the target at the start so a weapon or location never decides the group.
function combatGroup(description: string) {
	const target = description.replace(/^(?:eliminate|kill|shoot|locate and neutralize)\s+(?:(?:\d+|two)\s+)?/i, "");
	if (/^(?:sniper )?scavs?\b/i.test(target)) return "Scavs";
	if (/^(?:(?:BEAR|USEC) )?PMCs?\b/i.test(target)) return "PMCs";
	if (
		/^(?:any (?:scav )?boss|(?:the )?(?:wedge|"?minotaur|goons)|kaban|kollontay|glukhar|tagilla|sanitar|killa|reshala|shturman|knight|big pipe|birdeye|priest|partisan)\b/i.test(
			target,
		)
	)
		return "Bosses & guards";
	return "Other combat";
}

function section(type: string, description: string) {
	switch (type) {
		case "shoot":
			return combatGroup(description);
		case "mark":
			return "Mark";
		case "plantItem":
		case "plantQuestItem":
			return "Place";
		case "visit":
			return "Visit";
		case "findItem":
			return "Regular items";
		case "findQuestItem":
			return "Quest items";
		case "pickupQuestItem":
		case "giveItem":
			return "Hand over";
		case "extract":
			return "Extract";
		default:
			return "Other";
	}
}

export function buildRaidPlan(
	quests: QuestWorkspaceQuest[],
	checked: Record<string, Record<string, boolean>>,
	active: Set<string>,
	activeOnly: boolean,
) {
	const buckets = new Map<string, RaidBucket>();
	const items = new Map<string, RaidSupply>();
	for (const quest of quests) {
		const current = active.has(quest.id);
		if (activeOnly && !current) continue;
		const objectives = "objectives" in quest ? raidObjectives(quest.objectives) : quest.raidObjectives;
		const text =
			"objectives" in quest ? quest.objectives.map((o) => o.description).join(" ") : quest.objectiveSearchText;
		const stock = new Map<string, { find: number; give: number; findFir: number; giveFir: number }>();
		for (const o of objectives ?? []) {
			if (activeOnly && (o.optional || checked[quest.id]?.[o.id])) continue;
			const description = text.slice(o.start, o.start + o.length);
			const maps = new Set(o.maps?.map(getQuestMapGroupKey));
			if (!maps.size && o.itemId && (o.type === "findItem" || o.type === "giveItem")) {
				if (current && !checked[quest.id]?.[o.id]) {
					const need = stock.get(o.itemId) ?? { find: 0, give: 0, findFir: 0, giveFir: 0 };
					const key = o.type === "findItem" ? "find" : "give";
					need[key] += o.count ?? 1;
					if (o.fir) need[key === "find" ? "findFir" : "giveFir"] += o.count ?? 1;
					stock.set(o.itemId, need);
				}
				if (activeOnly) continue;
			}
			const label = section(o.type, description);
			if (!maps.size && quest.map && label !== "Other" && label !== "Hand over" && o.type !== "findItem")
				maps.add(getQuestMapGroupKey(quest.map.normalizedName));
			if (!maps.size) maps.add("any");
			for (const key of maps) {
				let bucket = buckets.get(key);
				if (!bucket) {
					bucket = { questIds: new Set(), sections: new Map() };
					buckets.set(key, bucket);
				}
				bucket.questIds.add(quest.id);
				let group = bucket.sections.get(label);
				if (!group) {
					group = { label, tasks: [] };
					bucket.sections.set(label, group);
				}
				group.tasks.push({ quest, id: o.id, description, count: Math.max(1, o.count ?? 1), optional: !!o.optional });
			}
		}
		for (const [itemId, n] of stock) {
			const need: RaidSupply = items.get(itemId) ?? { itemId, count: 0, firCount: 0, quests: [] };
			need.quests.push({ id: quest.id, name: quest.name });
			need.count += Math.max(n.find, n.give);
			need.firCount += Math.max(n.findFir, n.giveFir);
			items.set(itemId, need);
		}
	}
	return { buckets, items: [...items.values()] };
}

export function orderedSections(bucket?: RaidBucket) {
	const order = [
		...combatGroups,
		"Quest items",
		"Regular items",
		"Mark",
		"Place",
		"Visit",
		"Extract",
		"Hand over",
		"Other",
	];
	return [...(bucket?.sections.values() ?? [])].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
}

export function raidSummary({ tasks }: RaidSection) {
	return [
		...new Set(
			tasks.map(({ count, description }) => {
				const includesCount =
					description.startsWith("Eliminate " + count + " ") || description.includes("for " + count + " kills");
				return count > 1 && !includesCount ? count + " \u00d7 " + description : description;
			}),
		),
	];
}

import type { QuestWorkspaceQuest, QuestItemNeed } from "@/types/quests";
import { raidObjectives } from "../../../lib/quests/quest-summary";
import { getQuestMapGroupKey } from "../quest-map-groups";
import { MAP_EXPLORER_MAPS } from "../../../lib/cfg/map-explorer";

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

/** Keep the same target and task positions when comparing different maps. */
export function raidColumns(bucket: RaidBucket) {
	const groups = [
		...combatGroups.map((label) => ({ label, types: [label] })),
		{ label: "Items", types: ["Quest items", "Regular items", "Hand over"] },
		{ label: "Mark", types: ["Mark"] },
		{ label: "Place", types: ["Place"] },
		{ label: "Travel & other", types: ["Visit", "Extract", "Other"] },
	];
	return groups.map(({ label, types }) => ({
		label,
		tasks: types.flatMap((type) => bucket.sections.get(type)?.tasks ?? []),
	}));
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

const mapNames = new Set(MAP_EXPLORER_MAPS.map((map) => map.name.toLowerCase()));

// Only drop a list of alternative maps when the current card already identifies one.
function killSummary(description: string, count: number, mapName?: string) {
	const match = /^(?:eliminate|kill) (scavs?|pmcs?|pmc operatives?)(?: on (.+?))?\.?$/i.exec(description);
	if (!match) return;
	if (match[2]) {
		const locations = match[2].toLowerCase().split(/, (?:or )?| or /);
		if (!mapName || !locations.includes(mapName.toLowerCase()) || !locations.every((name) => mapNames.has(name)))
			return;
	}
	const target = /^scav/i.test(match[1]) ? "Scav" : "PMC";
	return count === 1 ? target + " kill" : count + " × " + target + " kills";
}

export function raidSummary({ tasks, label }: RaidSection, mapName?: string) {
	return [
		...new Set(
			tasks.map(({ count, description }) => {
				if (label === "Scavs" || label === "PMCs") {
					const summary = killSummary(description, count, mapName);
					if (summary) return summary;
				}
				const includesCount =
					description.startsWith("Eliminate " + count + " ") || description.includes("for " + count + " kills");
				return count > 1 && !includesCount ? count + " \u00d7 " + description : description;
			}),
		),
	];
}

import type { TarkovDataMode } from "../../types/common";
import type { TraderAlibiItemCount, TraderAlibiPageData } from "../../types/contracts";
import { TRADER_ALIBI_TRADER_IDS } from "./trader-alibi";

function positiveNumber(value: unknown): number | null {
	const number = typeof value === "string" ? Number(value) : value;
	return typeof number === "number" && Number.isFinite(number) && number > 0 ? number : null;
}

function itemCount(itemId: unknown, count: unknown): TraderAlibiItemCount | null {
	const amount = positiveNumber(count);
	return typeof itemId === "string" && itemId && amount !== null ? { itemId, count: amount } : null;
}

/**
 * Objective types that make fair clues: hand-ins, kills, quest items, locations and stashes. Finding items,
 * trader/task/skill requirements and status objectives are left out; they are vague or name a trader or quest.
 */
const OBJECTIVE_TYPES = new Set([
	"giveItem",
	"shoot",
	"visit",
	"plantItem",
	"findQuestItem",
	"mark",
	"plantQuestItem",
	"useItem",
	"extract",
	"buildItem",
]);
/** Every trader name, so no objective text points at its giver (or at another trader). */
const TRADER_NAMES =
	/\b(Prapor|Therapist|Skier|Peacekeeper|Mechanic|Ragman|Jaeger|Fence|Lightkeeper|Ref|BTR Driver)('s)?\b/g;
/** Hand-in text that says nothing without its item. */
const GENERIC_HAND_IN = /^Hand over the (item|items)$/i;

function maskTraders(text: string): string {
	return text.replace(TRADER_NAMES, (_, __, possessive) => (possessive ? "a trader's" : "a trader"));
}

type ObjectiveClue = TraderAlibiPageData["objectives"][number];

function toObjectiveClues(traderId: string, objectives: unknown): ObjectiveClue[] {
	if (!Array.isArray(objectives)) return [];
	return objectives.flatMap((objective): ObjectiveClue[] => {
		if (!objective || typeof objective !== "object") return [];
		const { type, description, count, itemIds, foundInRaid, maps } = objective as Record<string, unknown>;
		if (typeof type !== "string" || !OBJECTIVE_TYPES.has(type)) return [];
		if (typeof description !== "string" || !description.trim()) return [];
		const items = Array.isArray(itemIds) ? itemIds.filter((id): id is string => typeof id === "string") : [];
		const singleItem = type === "giveItem" && new Set(items).size === 1 ? items[0] : undefined;
		if (type === "giveItem" && !singleItem && GENERIC_HAND_IN.test(description.trim())) return [];
		const text = maskTraders(description.trim());
		const mapNames = Array.isArray(maps)
			? [
					...new Set(
						maps.flatMap((map) => {
							const name = (map as { name?: unknown } | null)?.name;
							return typeof name === "string" ? [name.replace(/ 21\+$/, "")] : [];
						}),
					),
				].filter((name) => !text.includes(name))
			: [];
		return [
			{
				traderId,
				type,
				text,
				count: positiveNumber(count) ?? 1,
				...(singleItem ? { itemId: singleItem, foundInRaid: foundInRaid === true } : {}),
				maps: mapNames,
			},
		];
	});
}

function level(value: unknown): number {
	const number = positiveNumber(value);
	return number === null ? 1 : Math.round(number);
}

const traders = new Set<string>(TRADER_ALIBI_TRADER_IDS);
type ClueRow = { traderId: unknown };
function eligible<T extends ClueRow>(row: T): row is T & { traderId: string } {
	return typeof row.traderId === "string" && traders.has(row.traderId);
}

export function traderClues(
	mode: TarkovDataMode,
	quests: (ClueRow & { objectives: unknown })[],
	barters: (ClueRow & {
		offeredItemId: unknown;
		offeredCount: unknown;
		requiredItems: unknown;
		minTraderLevel: unknown;
	})[],
	offers: (ClueRow & { itemId: unknown; minTraderLevel: unknown })[],
): TraderAlibiPageData {
	return {
		mode,
		objectives: quests.filter(eligible).flatMap((row) => toObjectiveClues(row.traderId, row.objectives)),
		barters: barters.filter(eligible).flatMap((row) => {
			const output = itemCount(row.offeredItemId, row.offeredCount);
			const inputs = Array.isArray(row.requiredItems)
				? row.requiredItems.map((input: { itemId?: unknown; count?: unknown }) =>
						itemCount(input?.itemId, input?.count),
					)
				: [];
			if (!output || !inputs.length || inputs.some((input) => !input)) return [];
			return [
				{
					traderId: row.traderId,
					level: level(row.minTraderLevel),
					output,
					inputs: inputs as TraderAlibiItemCount[],
				},
			];
		}),
		offers: offers
			.filter(eligible)
			.flatMap((row) =>
				typeof row.itemId === "string"
					? [{ traderId: row.traderId, itemId: row.itemId, level: level(row.minTraderLevel) }]
					: [],
			),
	};
}

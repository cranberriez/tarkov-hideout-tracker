import type {
	AcquisitionPlan,
	LockReason,
	RecipeCalculatorInput,
	RecipeEvaluation,
} from "../../../lib/price-calculation";
import { getRecipeLockReasons } from "../../../lib/price-calculation/availability";
import { acquisitionRouteKey, getAcquisitionRoutes } from "../../profit-pages/utils/recipes";
import { inputTime, type RouteChoices } from "./recipe-route-choices";

interface Step {
	itemId: string;
	key: string;
	method: AcquisitionPlan["method"];
	trader?: string;
	sourceId?: string;
	children: Step[];
}

interface Combination {
	durationSeconds: number;
	cost: number | null;
	locks: LockReason[];
	crafted: number;
	bartered: number;
	bought: number;
	steps: Step[];
}

export interface RecipeRoute extends Combination {
	choices: RouteChoices;
	profit: number | null;
}

const empty: Combination = { durationSeconds: 0, cost: 0, locks: [], crafted: 0, bartered: 0, bought: 0, steps: [] };
function compare(a: Combination, b: Combination) {
	return (
		(a.cost ?? Infinity) - (b.cost ?? Infinity) ||
		a.locks.length - b.locks.length ||
		a.crafted + a.bartered - (b.crafted + b.bartered)
	);
}

// Cache only the requested prefix. A shared ingredient can participate in several products.
type Sequence = (index: number) => Combination | undefined;
function sequence(source: Generator<Combination>): Sequence {
	const cache: Combination[] = [];
	return (index) => {
		while (cache.length <= index) {
			const entry = source.next();
			if (entry.done) return;
			cache.push(entry.value);
		}
		return cache[index];
	};
}

// Merge ordered rows. For a Cartesian product, the first value of each successive
// row is also ordered, so opening one new row at a time covers every pair exactly once.
function* merge(
	at: (row: number, column: number) => Combination | undefined,
	rowCount?: number,
): Generator<Combination> {
	const pending: { row: number; column: number; value: Combination }[] = [];
	function add(row: number, column: number) {
		const value = at(row, column);
		if (!value) return;
		let lo = 0,
			hi = pending.length;
		while (lo < hi) {
			const mid = (lo + hi) >>> 1;
			if (compare(pending[mid].value, value) < 0) hi = mid;
			else lo = mid + 1;
		}
		pending.splice(lo, 0, { row, column, value });
	}
	for (let i = 0; i < (rowCount ?? 1); i++) add(i, 0);
	while (pending.length) {
		const { row, column, value } = pending.pop()!;
		yield value;
		add(row, column + 1);
		if (rowCount === undefined && !column) add(row + 1, 0);
	}
}

function combine(a: Combination, b: Combination): Combination {
	return {
		cost: a.cost === null || b.cost === null ? null : a.cost + b.cost,
		durationSeconds: a.durationSeconds + b.durationSeconds,
		locks: [...a.locks, ...b.locks],
		crafted: a.crafted + b.crafted,
		bartered: a.bartered + b.bartered,
		bought: a.bought + b.bought,
		steps: [...a.steps, ...b.steps],
	};
}

function product(left: Sequence, right: Sequence): Sequence {
	return sequence(
		merge((row, column) => {
			const a = left(row),
				b = right(column);
			return a && b ? combine(a, b) : undefined;
		}),
	);
}

function choicesFor(steps: Step[], prefix = "", choices: RouteChoices = {}): RouteChoices {
	steps.forEach((step, index) => {
		const path = prefix + index;
		choices[path] = step.key;
		choicesFor(step.children, path + "/" + step.key + "/", choices);
	});
	return choices;
}

export function rankedRecipeRoutes(
	evaluation: RecipeEvaluation,
	input: RecipeCalculatorInput,
	limit: number,
): RecipeRoute[] {
	const memo = new Map<AcquisitionPlan, Sequence>();
	const recipes = new Map([...input.crafts, ...input.barters].map((recipe) => [recipe.id, recipe]));
	const single: Sequence = (index) => (index === 0 ? empty : undefined);
	function ingredients(plans: AcquisitionPlan[]): Sequence {
		return plans.length ? plans.map(options).reduce(product) : single;
	}
	function options(plan: AcquisitionPlan): Sequence {
		const cached = memo.get(plan);
		if (cached) return cached;
		const variants = [...getAcquisitionRoutes(plan), ...(plan.lockedAlternatives ?? [])].filter(
			(route) => route.method !== "sell",
		);
		const rows: Sequence[] = variants.map((route) => {
			const key = acquisitionRouteKey(route);
			const children = route.children ?? [];
			const recipe = route.sourceId && recipes.get(route.sourceId);
			const locked = "lockReasons" in route;
			const reasons = children.length && recipe ? getRecipeLockReasons(recipe, input) : locked ? route.lockReasons : [];
			const leafCost = locked
				? route.estimatedUnitPrice === undefined
					? null
					: route.estimatedUnitPrice * plan.quantity
				: route.totalCost;
			const parts = ingredients(children);
			// The optimizer already includes its original children's time in each alternative.
			const ownTime = (route.durationSeconds ?? 0) - inputTime(children);
			return (index: number) => {
				const sub = parts(index);
				if (!sub) return;
				const batches = route.batches ?? 1;
				return {
					cost: plan.isTool ? 0 : children.length ? sub.cost : leafCost,
					durationSeconds: plan.isTool ? 0 : ownTime + sub.durationSeconds,
					locks: [...reasons, ...sub.locks],
					crafted: sub.crafted + (route.method === "craft" ? batches : 0),
					bartered: sub.bartered + (route.method === "barter" ? batches : 0),
					bought: sub.bought + (route.method === "flea" || route.method === "trader" ? plan.quantity : 0),
					steps: [
						{
							itemId: plan.itemId,
							key,
							method: route.method,
							trader: route.traderOffer?.traderId,
							sourceId: route.sourceId,
							children: sub.steps,
						},
					],
				};
			};
		});
		if (!rows.length)
			rows.push((index) =>
				index === 0
					? {
							...empty,
							cost: plan.isTool ? 0 : null,
							locks: plan.lockReasons ?? [],
							steps: [
								{
									itemId: plan.itemId,
									key: acquisitionRouteKey(plan),
									method: plan.method,
									trader: undefined,
									sourceId: plan.sourceId,
									children: [],
								},
							],
						}
					: undefined,
			);
		const result = sequence(merge((row, column) => rows[row](column), rows.length));
		memo.set(plan, result);
		return result;
	}
	const list = ingredients(evaluation.requiredItems);
	const result: RecipeRoute[] = [];
	for (let index = 0; index < limit; index++) {
		const row = list(index);
		if (!row) break;
		const cost = !evaluation.requiredItems.length || evaluation.craft?.requiredQuestItems.length ? null : row.cost;
		result.push({
			...row,
			durationSeconds: (evaluation.craft?.duration ?? 0) + row.durationSeconds,
			cost,
			locks: [...evaluation.lockReasons, ...row.locks],
			choices: choicesFor(row.steps),
			profit: cost === null || evaluation.sellValue === null ? null : evaluation.sellValue - cost,
		});
	}
	return result;
}

import { ItemImage } from "@/components/entities/item-image";
import { ArrowDown, Check, LockKeyhole, Clock3, Wrench, RefreshCw, ShoppingCart } from "lucide-react";
import { traderInfo } from "@/lib/data/traders";
import { RouteGlyph, routeChipClasses } from "@/features/profit-pages/components/RouteIcon";
import { formatDuration, formatQuantity, formatSignedRoubles } from "@/features/profit-pages/utils/formatters";
import { acquisitionRouteKey } from "@/features/profit-pages/utils/recipes";
import { summarizeLockReasons } from "@/features/profit-pages/utils/lock-summary";
import type { AcquisitionPlan } from "@/lib/price-calculation";
import type { RecipeRoute } from "./recipe-routes";
import type { useRecipeBreakdownController } from "./useRecipeBreakdownController";

type Controller = ReturnType<typeof useRecipeBreakdownController>;
export const ROUTE_PAGE_SIZE = 25;

function matches(route: RecipeRoute, plans: AcquisitionPlan[], prefix = ""): boolean {
	return plans.every((plan, index) => {
		const key = acquisitionRouteKey(plan);
		const path = prefix + index;
		return route.choices[path] === key && matches(route, plan.children, path + "/" + key + "/");
	});
}

type Step = RecipeRoute["steps"][number];

function describeStep(step: Step, context: Controller["routeContext"]) {
	const item = context.itemById[step.itemId];
	const name = item?.shortName ?? item?.name ?? step.itemId;
	const craft = context.craftsById[step.sourceId ?? ""];
	const traderId = step.trader ?? context.bartersById[step.sourceId ?? ""]?.traderId;
	const trader = traderId ? (context.tradersById[traderId]?.name ?? traderInfo(traderId).name) : undefined;
	switch (step.method) {
		case "flea":
			return `${name} from the flea market`;
		case "trader":
			return `${name} from ${trader ?? "a trader"}`;
		case "barter":
			return trader ? `Barter for ${name} with ${trader}` : `Barter for ${name}`;
		case "craft": {
			const station = craft && context.stationsById[craft.stationId]?.name;
			return station ? `Craft ${name} at ${station}` : `Craft ${name}`;
		}
		case "empty":
			return `Use empty ${name}`;
		case "sell":
			return `Use owned ${name}`;
		case "unavailable":
			return `${name} unavailable`;
	}
}

function flattenSteps(steps: Step[]): Step[] {
	return steps.flatMap((step) => [step, ...flattenSteps(step.children)]);
}

const columns =
	"grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 px-3 @3xl:grid-cols-[2rem_minmax(0,1fr)_8rem_4.5rem_4.5rem_4.5rem_5.5rem_7.5rem] @3xl:px-4";

function IngredientIcon({ step, context }: { step: Step; context: Controller["routeContext"] }) {
	const item = context.itemById[step.itemId];
	const label = flattenSteps([step])
		.map((part) => describeStep(part, context))
		.join("\n");
	return (
		<span
			role="img"
			aria-label={label}
			title={label}
			className="relative grid size-9 place-items-center rounded-md bg-highlight/[0.05] ring-1 ring-inset ring-highlight/[0.06]"
		>
			{item ? (
				<ItemImage item={item} size={32} className="size-8 object-contain" />
			) : (
				<span className="text-xs">?</span>
			)}
			<span
				className={`absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-[4px] ring-2 ring-background ${routeChipClasses(step.method)}`}
			>
				<RouteGlyph method={step.method} className="size-2.5 stroke-[3]" />
			</span>
		</span>
	);
}

const metrics = [
	{ key: "crafted", label: "Crafts", icon: Wrench, title: "Ingredient craft batches" },
	{ key: "bartered", label: "Barters", icon: RefreshCw, title: "Ingredient barter exchanges" },
	{
		key: "bought",
		label: "Bought",
		icon: ShoppingCart,
		title: "Units bought from traders or the flea market, including tools",
	},
] as const;

export function RecipeRouteList({ vm }: { vm: Controller }) {
	const { routes, routeLimit, routeContext, pricingContext } = vm;
	return (
		<div className="@container border-y border-border-color bg-background/50">
			<div className="max-h-[clamp(14rem,calc(90dvh-16rem),36rem)] overflow-y-auto overscroll-contain">
				<div
					className={`${columns} sticky top-0 z-10 border-b border-border-color bg-card py-3 text-[11px] font-semibold text-muted-foreground`}
				>
					<span className="text-center">#</span>
					<span>Ingredients</span>
					<span className="hidden @3xl:block">Access</span>
					{metrics.map(({ key, label, title, icon: Icon }) => (
						<span key={key} className="hidden items-center justify-center gap-1.5 @3xl:flex" title={title}>
							<Icon size={13} />
							{label}
						</span>
					))}
					<span
						className="hidden items-center justify-end gap-1.5 @3xl:flex"
						title="Total craft time including ingredient crafts"
					>
						<Clock3 size={13} />
						Time
					</span>
					<span className="flex items-center justify-end gap-1 text-foreground">
						Profit <ArrowDown size={13} />
					</span>
				</div>
				{routes.slice(0, routeLimit).map((route, i) => {
					const locks = summarizeLockReasons(route.locks, pricingContext.lockChipNames);
					const selected = Boolean(vm.evaluation && matches(route, vm.evaluation.requiredItems));
					const nested = flattenSteps(route.steps.flatMap((step) => step.children));
					const time = route.durationSeconds > 0 ? formatDuration(route.durationSeconds) : "—";
					const banned = [
						...new Set(
							[...route.steps, ...nested]
								.filter((step) => step.method === "flea" && routeContext.itemById[step.itemId]?.onFleaMarket === false)
								.map(
									(step) =>
										routeContext.itemById[step.itemId]?.shortName ??
										routeContext.itemById[step.itemId]?.name ??
										step.itemId,
								),
						),
					];
					const access = locks
						.map((lock) =>
							lock.kind === "flea" && banned.length ? `No flea market for ${banned.join(", ")}` : lock.label,
						)
						.join(" · ");
					return (
						<button
							type="button"
							key={i}
							aria-pressed={selected}
							onClick={() => vm.selectRoute(route.choices)}
							className={`${columns} relative w-full gap-y-2.5 border-b border-border-color/60 py-3 text-left text-xs tabular-nums transition-colors last:border-b-0 hover:bg-highlight/[0.045] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand aria-pressed:bg-brand/[0.075]`}
						>
							{selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-brand" />}
							<span
								className={`flex flex-col items-center font-mono text-[11px] ${selected ? "text-brand" : "text-muted-foreground"}`}
							>
								{i + 1}
								{selected && <Check size={13} aria-label="Selected" />}
							</span>
							<span className="flex flex-wrap gap-2.5 pr-1 pb-1">
								{route.steps.map((step, index) => (
									<IngredientIcon key={index} step={step} context={routeContext} />
								))}
							</span>
							{access ? (
								<span
									className="col-span-2 col-start-2 flex items-center gap-1.5 text-[11px] text-warning @3xl:col-auto @3xl:row-start-1 @3xl:col-start-3"
									title={locks.map((lock) => lock.title).join("\n")}
								>
									<LockKeyhole size={12} className="shrink-0" aria-label="Locked" />
									{access}
								</span>
							) : (
								<span className="hidden text-[11px] text-muted-foreground @3xl:block">Available</span>
							)}
							{metrics.map(({ key }) => (
								<span
									key={key}
									className={`hidden text-center font-mono text-[13px] @3xl:block ${route[key] ? "font-medium text-foreground" : "text-muted-foreground/60"}`}
								>
									{formatQuantity(route[key])}
								</span>
							))}
							<span className="hidden whitespace-nowrap text-right text-muted-foreground @3xl:block">{time}</span>
							<span className="col-start-3 row-start-1 flex flex-col items-end gap-1 @3xl:col-start-8">
								<span
									className={`whitespace-nowrap font-mono text-[13px] font-semibold ${route.profit === null ? "text-muted-foreground" : route.profit < 0 ? "text-danger" : "text-success"}`}
								>
									{route.profit === null ? "Unpriced" : formatSignedRoubles(route.profit)}
								</span>
								<span className="flex items-center gap-1 text-[11px] text-muted-foreground @3xl:hidden">
									<Clock3 size={11} />
									{time}
								</span>
							</span>
							<span className="col-span-2 col-start-2 row-start-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground @3xl:hidden">
								{metrics.map(({ key, label, icon: Icon }) => (
									<span key={key} className="flex items-center gap-1">
										<Icon size={12} />
										{label}
										<strong className="ml-0.5 text-foreground">{formatQuantity(route[key])}</strong>
									</span>
								))}
							</span>
						</button>
					);
				})}
				{routes.length > routeLimit && (
					<button
						type="button"
						onClick={() => vm.setRouteLimit((limit) => limit + ROUTE_PAGE_SIZE)}
						className="w-full border-t border-border-color p-3 text-xs font-medium text-brand hover:bg-highlight/5"
					>
						Show more routes
					</button>
				)}
			</div>
		</div>
	);
}

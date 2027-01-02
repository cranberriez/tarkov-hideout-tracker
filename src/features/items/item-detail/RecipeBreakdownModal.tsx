"use client";

import { useState } from "react";
import { List, Network, Route } from "lucide-react";
import { RecipeRouteList, ROUTE_PAGE_SIZE } from "./RecipeRouteList";
import { RecipeTree } from "./RecipeTree";
import { toolsFirst } from "@/lib/price-calculation/recipe-input";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, Wrench, X } from "lucide-react";
import { DialogTitle } from "@/components/ui/dialog";
import type { RecipeBreakdownTarget } from "@/lib/stores/useUIStore";
import { ProfitPricingContext } from "@/features/profit-pages/components/ProfitPricingContext";
import { MetricList, useSellSourceNote } from "@/features/profit-pages/components/ProfitCells";
import { RecipeChainBranch } from "@/features/profit-pages/components/RecipeChain";
import { RecipeItem } from "@/features/profit-pages/components/RecipeItem";
import { RecipeRequirements } from "@/features/profit-pages/components/RecipeRequirements";
import { formatDuration } from "@/features/profit-pages/utils/formatters";
import { acquisitionRouteKey } from "@/features/profit-pages/utils/recipes";
import { ingredientLockReasons, unpricedIngredientIds } from "@/features/profit-pages/utils/lock-summary";
import type { RecipeEvaluation } from "@/lib/price-calculation";
import { ITEM_DETAIL_LOADING_CLASS, ItemDetailLoading } from "./ItemDetailLoading";
import { BACK_PANEL_HEIGHT_CLASS, ItemDetailBackButton, PANEL_HEIGHT_CLASS } from "./ItemDetailBackButton";
import type { ItemDetailEntry } from "./item-detail-navigation";
import { useRecipeBreakdownController } from "./useRecipeBreakdownController";
import { ItemDetailSection } from "./ItemDetailSection";
import headerStyles from "./ItemDetailHeader.module.css";

export interface RecipeBreakdownModalProps {
	recipe: RecipeBreakdownTarget;
	previousEntry: ItemDetailEntry | null;
	onBack: () => void;
	onClose: () => void;
}

/** Item-dialog view of one recipe's profit: replaces the item view; Back returns to it. */
export function RecipeBreakdownContent({ recipe, previousEntry, onBack, onClose }: RecipeBreakdownModalProps) {
	const vm = useRecipeBreakdownController(recipe);
	const kindLabel = recipe.kind === "barter" ? "Barter" : "Craft";
	const KindIcon = recipe.kind === "barter" ? RefreshCw : Wrench;

	return (
		<div
			aria-busy={vm.loading}
			className={vm.loading ? ITEM_DETAIL_LOADING_CLASS : "pointer-events-auto relative mx-auto w-full lg:max-w-5xl"}
		>
			<DialogTitle className="sr-only">{`${kindLabel} breakdown: ${vm.output.name}`}</DialogTitle>
			{vm.loading ? (
				<ItemDetailLoading item={vm.output} onClose={onClose} label={`Loading ${kindLabel.toLowerCase()} breakdown…`} />
			) : (
				<>
					{previousEntry && <ItemDetailBackButton previousEntry={previousEntry} onBack={onBack} />}
					<div
						className={`${headerStyles.hero} flex w-full flex-col bg-card lg:min-h-0 lg:overflow-hidden lg:rounded-2xl lg:shadow-2xl ${previousEntry ? BACK_PANEL_HEIGHT_CLASS : PANEL_HEIGHT_CLASS}`}
					>
						<header className="flex shrink-0 items-center gap-3 px-4 pt-4 sm:px-6">
							<div className="flex min-w-0 items-center gap-2 text-brand">
								<KindIcon size={16} aria-hidden="true" />
								<p className="text-[11px] font-semibold uppercase tracking-[0.12em]">{kindLabel} breakdown</p>
							</div>
							<div className="ml-auto flex items-center gap-3">
								<Link
									href={vm.profitHref}
									className="inline-flex items-center gap-0.5 rounded-xs text-[11px] font-medium text-muted-foreground transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
								>
									Profit page
									<ArrowUpRight size={13} aria-hidden="true" className="shrink-0" />
								</Link>
								<button
									type="button"
									onClick={onClose}
									className="flex size-9 items-center justify-center rounded-full bg-highlight/5 text-muted-foreground transition-colors hover:bg-highlight/10 hover:text-foreground"
									aria-label="Close item details"
								>
									<X size={18} />
								</button>
							</div>
						</header>

						<div className="space-y-5 p-4 sm:px-6 sm:pb-6 lg:min-h-0 lg:overflow-y-auto">
							{vm.error || !vm.evaluation ? (
								<div className="flex flex-wrap items-center gap-3 px-4 py-6 text-sm text-warning">
									{vm.error ?? "Profit data is unavailable for this recipe."}
									<button
										type="button"
										onClick={vm.retry}
										className="rounded border border-warning/30 px-2 py-1 text-xs hover:bg-warning/10"
									>
										Try again
									</button>
								</div>
							) : (
								<ProfitPricingContext.Provider value={vm.pricingContext}>
									<Breakdown vm={vm} evaluation={vm.evaluation} />
								</ProfitPricingContext.Provider>
							)}
						</div>
					</div>
				</>
			)}
		</div>
	);
}

function Breakdown({
	vm,
	evaluation,
}: {
	vm: ReturnType<typeof useRecipeBreakdownController>;
	evaluation: RecipeEvaluation;
}) {
	const { routeContext, overrides, originalEvaluation } = vm;
	const [showTree, setShowTree] = useState(false);
	const owned = vm.ingredientMode === "Owned";
	const sellSourceNote = useSellSourceNote(vm.output, evaluation.outputCount, evaluation.sellSourceLabel, overrides);
	const unpricedNames = unpricedIngredientIds(evaluation).map(
		(itemId) => routeContext.itemById[itemId]?.shortName ?? routeContext.itemById[itemId]?.name ?? itemId,
	);
	const sourceName = vm.source?.name;

	return (
		<>
			{vm.warning && <p className="text-xs text-warning">{vm.warning}</p>}
			<div className="flex gap-4 border-b border-border-color" role="group" aria-label="Recipe view">
				{[
					{ label: "Breakdown", icon: List, tree: false },
					{ label: "Acquisition tree", icon: Network, tree: true },
				].map(({ label, icon: Icon, tree }) => (
					<button
						type="button"
						key={label}
						aria-pressed={showTree === tree}
						onClick={() => {
							vm.setRouteLimit(0);
							setShowTree(tree);
						}}
						className="flex items-center gap-2 border-b-2 border-transparent pb-2 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:border-brand aria-pressed:text-brand"
					>
						<Icon size={16} />
						{label}
					</button>
				))}
			</div>
			{!showTree && !vm.routeLimit && (
				<section className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(240px,32%)]">
					<div className="relative min-w-0">
						<span aria-hidden="true" className="pointer-events-none absolute left-0 top-0 size-20 sm:size-24">
							<span className={`${headerStyles.preview} block size-full`} />
						</span>
						<RecipeItem
							featured
							item={vm.output}
							count={evaluation.outputCount}
							method={evaluation.kind}
							totalPrice={evaluation.grossSellValue === undefined ? evaluation.sellValue : evaluation.grossSellValue}
							priceKind="sell"
							sellValueIsEstimate={evaluation.sellValueIsEstimate ?? false}
							showRouteIcon={false}
							overrides={overrides}
							onPriceChange={vm.onPriceChange}
							routeContext={routeContext}
							detail={
								evaluation.barter
									? `Barter with ${sourceName ?? "unknown trader"} at LL${evaluation.barter.minTraderLevel}`
									: `Craft at ${sourceName ?? "unknown station"} level ${evaluation.craft?.level ?? "?"} · ${formatDuration(evaluation.craft?.duration ?? 0)}`
							}
						/>
						<RecipeRequirements inline evaluation={evaluation} source={vm.source} itemById={routeContext.itemById} />
					</div>
					<MetricList
						warning={unpricedNames.length ? `No price: ${unpricedNames.join(", ")}` : undefined}
						rows={[
							{
								label: owned ? "Input value" : "Cost",
								value: evaluation.cost,
								originalValue: originalEvaluation?.cost,
							},
							{ label: "Sale proceeds", note: sellSourceNote, value: evaluation.sellValue },
							{
								label: "Profit",
								note: evaluation.durationSeconds > 0 ? formatDuration(evaluation.durationSeconds) : undefined,
								value: evaluation.profit,
								signed: true,
								originalValue: originalEvaluation?.profit,
							},
							...(evaluation.kind === "craft"
								? [
										{
											label: "Profit / hour",
											value: evaluation.profitPerHour,
											signed: true,
											originalValue: originalEvaluation?.profitPerHour,
										},
									]
								: []),
						]}
					/>
				</section>
			)}

			<ItemDetailSection
				title={vm.routeLimit ? (vm.output.shortName ?? vm.output.name) : "Ingredients"}
				className="[&>div:first-child]:flex-wrap"
				aside={
					<div className="ml-auto flex items-center gap-2">
						<div role="group" aria-label="Ingredient pricing" className="flex rounded-lg bg-shadow/25 p-0.5">
							{(["Best", "Accessible", "Buy all", "Owned"] as const).map((mode) => (
								<button
									type="button"
									key={mode}
									title={mode === "Best" ? "Highest profit including locked sources" : undefined}
									aria-pressed={vm.ingredientMode === mode && !vm.hasChanges}
									onClick={() => vm.setIngredientMode(mode)}
									className="rounded-md px-2 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground aria-pressed:bg-brand/15 aria-pressed:text-brand sm:px-3 sm:text-xs"
								>
									{mode}
								</button>
							))}
						</div>
						<button
							type="button"
							aria-label="Compare recipe routes"
							title="Compare recipe routes"
							aria-expanded={vm.routeLimit > 0}
							className="flex size-8 items-center justify-center rounded-lg bg-highlight/5 text-muted-foreground hover:text-foreground aria-expanded:bg-brand/15 aria-expanded:text-brand"
							onClick={() => vm.setRouteLimit(vm.routeLimit ? 0 : ROUTE_PAGE_SIZE)}
						>
							<Route size={16} />
						</button>
					</div>
				}
			>
				{vm.routeLimit ? (
					<RecipeRouteList vm={vm} />
				) : showTree ? (
					<RecipeTree
						evaluation={evaluation}
						context={routeContext}
						owned={owned}
						options={vm.options}
						onRouteChange={vm.onRouteChange}
					/>
				) : (
					<div className="@container/ingredients space-y-1.5">
						{toolsFirst(evaluation.requiredItems).map(({ plan, index }) => (
							<div
								key={`${plan.itemId}:${plan.isTool === true}:${index}`}
								className="rounded-lg bg-highlight/[0.035] px-2 py-1.5"
							>
								<RecipeItem
									item={routeContext.itemById[plan.itemId]}
									count={plan.quantity}
									method={plan.method}
									totalPrice={plan.totalCost}
									plan={plan}
									lockReasons={ingredientLockReasons(plan)}
									priceKind={vm.options?.get(plan)?.owned && !plan.isTool ? "sell" : "buy"}
									choice={vm.options?.get(plan)}
									overrides={overrides}
									onPriceChange={vm.onPriceChange}
									routeContext={routeContext}
									compactLine
									onGoToRecipe={vm.goToRecipe}
									onRouteChange={(routeKey) => vm.onRouteChange(String(index), routeKey)}
									baseRouteKey={
										vm.baseEvaluation?.requiredItems[index]
											? acquisitionRouteKey(vm.baseEvaluation.requiredItems[index])
											: undefined
									}
									recipeCost={evaluation.cost}
								/>
								{/* Below lg the ingredient row expands its own chain on tap, as on the profit pages. */}
								{(plan.method === "barter" || plan.method === "craft") && (
									<div className="max-lg:hidden">
										<RecipeChainBranch plan={plan} routeContext={routeContext} onGoToRecipe={vm.goToRecipe} />
									</div>
								)}
							</div>
						))}
					</div>
				)}
				{vm.hasChanges && (
					<button
						className="mt-2 text-xs font-medium text-brand hover:underline"
						type="button"
						onClick={vm.resetRoutes}
					>
						Reset ingredient choices
					</button>
				)}
			</ItemDetailSection>
		</>
	);
}

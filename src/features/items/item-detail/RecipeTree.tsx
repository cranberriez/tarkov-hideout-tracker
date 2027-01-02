import { useEffect, useMemo, useState } from "react";
import { LockKeyhole, Maximize, Minimize, Scan, Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ItemImage } from "@/components/entities/item-image";
import { RecipeInputCondition } from "@/components/entities/recipe-input-condition";
import { useMapViewport } from "@/features/maps/tarkov-map/useMapViewport";
import { RouteIcon } from "@/features/profit-pages/components/RouteIcon";
import { RouteSelector } from "@/features/profit-pages/components/RouteSelector";
import type { IngredientChoice } from "./recipe-route-choices";
import type { RouteContext } from "@/features/profit-pages/types";
import { formatQuantity, formatRoundedRoubles } from "@/features/profit-pages/utils/formatters";
import { ingredientLockReasons } from "@/features/profit-pages/utils/lock-summary";
import { acquisitionRouteKey, describeChainRoute } from "@/features/profit-pages/utils/recipes";
import type { AcquisitionPlan, RecipeEvaluation } from "@/lib/price-calculation";
import { CARD_WIDTH, HEADER_HEIGHT, ROW_HEIGHT, layoutRecipeTree } from "./recipe-tree-layout";

interface RecipeTreeProps {
	evaluation: RecipeEvaluation;
	context: RouteContext;
	owned: boolean;
	options?: ReadonlyMap<AcquisitionPlan, IngredientChoice>;
	onRouteChange: (path: string, key: string) => void;
}
export function RecipeTree(props: RecipeTreeProps) {
	const [full, setFull] = useState(false);
	const canvas = <TreeCanvas {...props} full={full} toggle={() => setFull(!full)} />;
	if (!full) return canvas;
	return (
		<Dialog open onOpenChange={setFull}>
			<DialogContent showCloseButton={false} className="h-dvh w-screen max-w-none rounded-none border-0 p-0">
				<DialogTitle className="sr-only">Acquisition tree</DialogTitle>
				{canvas}
			</DialogContent>
		</Dialog>
	);
}

function TreeCanvas({
	full,
	toggle,
	evaluation,
	context,
	owned,
	options,
	onRouteChange,
}: RecipeTreeProps & { full: boolean; toggle: () => void }) {
	const layout = useMemo(() => layoutRecipeTree(evaluation), [evaluation]);
	const { frame, size, view, reset, zoomAt, handlers, toScreen } = useMapViewport({ unitsPerMetre: 1 });
	const fit = useMemo(
		() => ({
			cx: layout.left + layout.width / 2,
			cy: layout.height / 2,
			scale: Math.max(0.05, Math.min(1.15, (size.width - 32) / layout.width, (size.height - 32) / layout.height)),
		}),
		[layout.left, layout.width, layout.height, size],
	);
	useEffect(() => {
		reset(fit);
	}, [fit, reset]);
	useEffect(() => {
		const element = frame.current;
		const preventScroll = (event: WheelEvent) => event.preventDefault();
		element?.addEventListener("wheel", preventScroll, { passive: false });
		return () => element?.removeEventListener("wheel", preventScroll);
	}, [frame]);

	const drawing = useMemo(
		() => (
			<>
				<svg aria-hidden="true" className="absolute overflow-visible" width="1" height="1">
					{layout.edges.map(({ x, y, targetY, kind }, i) => (
						<path
							key={i}
							d={`M${x + 12} ${y} C${x - 36} ${y} ${x - layout.gap + 36} ${targetY} ${x - layout.gap} ${targetY}`}
							className={kind === "craft" ? "text-acquisition-craft" : "text-acquisition-barter"}
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						/>
					))}
				</svg>
				{layout.cards.map(({ x, y, node, rows }, index) => {
					const item = context.itemById[node.itemId];
					const craft = node.kind === "craft" && node.sourceId ? context.craftsById[node.sourceId] : undefined;
					const barter = node.kind === "barter" && node.sourceId ? context.bartersById[node.sourceId] : undefined;
					const source = craft
						? `${context.stationsById[craft.stationId]?.name ?? craft.stationId} · Lv ${craft.level}`
						: barter
							? `${context.tradersById[barter.traderId]?.name ?? barter.traderId} · LL${barter.minTraderLevel}`
							: "Unknown source";
					const count = node.plan
						? (craft?.productCount ?? barter?.offeredCount ?? 0) * node.batches
						: evaluation.outputCount;
					const locks = node.plan ? ingredientLockReasons(node.plan) : evaluation.lockReasons;
					const estimated = locks.length > 0 || rows.some((row) => !row.isTool && ingredientLockReasons(row).length);
					return (
						<section
							key={index}
							style={{ left: x, top: y, width: CARD_WIDTH }}
							className={`absolute rounded-xl bg-card shadow-lg ring-1 ${index === 0 ? "ring-brand" : "ring-border-color"}`}
						>
							<div
								style={{ height: HEADER_HEIGHT }}
								className="flex items-center gap-2 rounded-t-xl bg-highlight/[0.07] px-3"
							>
								{item && <ItemImage item={item} size={40} className="size-10 shrink-0 object-contain" />}
								<div className="min-w-0 flex-1">
									<h4 className="truncate text-sm font-semibold" title={item?.name}>
										{item?.shortName ?? item?.name ?? node.itemId} ×{count ? formatQuantity(count) : "?"}
									</h4>
									<div className="flex items-center gap-1 text-[11px] text-muted-foreground">
										<RouteIcon inline method={node.kind} title={node.kind} />
										<span className="truncate" title={source}>
											{source}
										</span>
										{node.batches > 1 && <span className="shrink-0">×{node.batches}</span>}
									</div>
								</div>
								<div className="text-right text-[10px] text-muted-foreground">
									{estimated ? (
										<span
											className="text-warning"
											title={locks.map((r) => r.message).join("\n") || "Includes locked inputs"}
										>
											{node.cost === null ? "Locked" : "Estimate"}
											{node.plan && ` ×${formatQuantity(node.plan.quantity)}`}
										</span>
									) : owned && !index ? (
										"Input value"
									) : (
										"Cost"
									)}
									<div className="font-mono text-xs font-semibold text-foreground">
										{node.cost === null ? "Unpriced" : formatRoundedRoubles(node.cost)}
									</div>
								</div>
							</div>
							{rows.map((plan, i) => {
								const input = context.itemById[plan.itemId];
								const choice = options?.get(plan);
								const route = choice?.owned
									? plan.isTool
										? "Owned"
										: "Owned · sell value"
									: describeChainRoute(plan, context);
								const locks = ingredientLockReasons(plan);
								return (
									<div
										key={i}
										style={{ height: ROW_HEIGHT }}
										className="flex items-center gap-2 border-t border-border-color pr-3"
									>
										<div
											className="-ml-3 shrink-0 rounded bg-card leading-none"
											onPointerDown={(event) => event.stopPropagation()}
											onDoubleClick={(event) => event.stopPropagation()}
											onWheel={(event) => event.stopPropagation()}
										>
											{choice ? (
												<RouteSelector
													plan={plan}
													item={input}
													routeContext={context}
													choice={choice}
													bestRouteKey={acquisitionRouteKey(choice.base)}
													changedFromBase={
														choice.owned || acquisitionRouteKey(choice.base) !== acquisitionRouteKey(plan)
													}
													onSelect={(key) => onRouteChange(choice.path, key)}
												/>
											) : (
												<RouteIcon method={plan.method} preview filled title={route} />
											)}
										</div>
										{input && <ItemImage item={input} size={30} className="size-8 shrink-0 object-contain" />}
										<div className="min-w-0 flex-1">
											<div className="flex items-center gap-1 text-xs font-medium">
												<span className="truncate" title={input?.name ?? plan.itemId}>
													{input?.shortName ?? input?.name ?? plan.itemId}
												</span>
												<span>×{formatQuantity(plan.quantity)}</span>
												<RecipeInputCondition input={plan} />
											</div>
											<div className="truncate text-[11px] text-muted-foreground" title={route}>
												{route}
											</div>
										</div>
										<div className="text-right font-mono text-xs">
											{locks.length > 0 && (
												<div
													title={locks.map((r) => r.message).join("\n")}
													className="flex items-center justify-end gap-1 text-[10px] text-warning"
												>
													<LockKeyhole size={10} />
													Locked
												</div>
											)}
											{plan.isTool ? (
												<span className="text-info" title="Reusable tool excluded from cost">
													Tool
												</span>
											) : plan.totalCost === null ? (
												"Unpriced"
											) : (
												formatRoundedRoubles(plan.totalCost)
											)}
										</div>
									</div>
								);
							})}
						</section>
					);
				})}
			</>
		),
		[layout, context, evaluation.lockReasons, evaluation.outputCount, owned, options, onRouteChange],
	);

	return (
		<div
			className={
				full
					? "flex h-full flex-col bg-background"
					: "overflow-hidden rounded-xl border border-border-color bg-background"
			}
		>
			<div className="flex items-center gap-1 border-b border-border-color px-2 py-1 text-xs text-muted-foreground">
				<span className="mr-auto px-1">
					Profit <strong className="font-mono text-foreground">{formatRoundedRoubles(evaluation.profit)}</strong>
				</span>
				<button
					type="button"
					className="rounded p-2 hover:bg-highlight/10"
					aria-label="Zoom out"
					onClick={() => zoomAt(0.8)}
				>
					<Minus size={16} />
				</button>
				<span className="w-11 text-center font-mono">{Math.round(view.scale * 100)}%</span>
				<button
					type="button"
					className="rounded p-2 hover:bg-highlight/10"
					aria-label="Zoom in"
					onClick={() => zoomAt(1.25)}
				>
					<Plus size={16} />
				</button>
				<button
					type="button"
					className="rounded p-2 hover:bg-highlight/10"
					aria-label="Fit tree"
					title="Fit tree"
					onClick={() => reset(fit)}
				>
					<Scan size={16} />
				</button>
				<button
					type="button"
					className="rounded p-2 hover:bg-highlight/10"
					onClick={toggle}
					aria-pressed={full}
					aria-label={full ? "Exit full screen" : "Full screen"}
					title={full ? "Exit full screen" : "Full screen"}
				>
					{full ? <Minimize size={16} /> : <Maximize size={16} />}
				</button>
			</div>
			<div
				ref={frame}
				{...handlers}
				className={`relative ${full ? "min-h-0 flex-1" : "h-[clamp(300px,calc(85dvh-280px),680px)]"} touch-none cursor-grab overflow-hidden select-none active:cursor-grabbing [&_img]:pointer-events-none`}
				style={{
					backgroundImage: "radial-gradient(circle, var(--border-color) 1px, transparent 1px)",
					backgroundSize: "20px 20px",
				}}
			>
				<div className="absolute origin-top-left" style={{ ...toScreen(0, 0), transform: `scale(${view.scale})` }}>
					{drawing}
				</div>
			</div>
		</div>
	);
}

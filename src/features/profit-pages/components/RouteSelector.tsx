"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AcquisitionPlan } from "@/lib/price-calculation";
import type { ItemSummary } from "@/types/items";
import type { RouteContext } from "../types";
import { acquisitionRouteKey, getAcquisitionRoutes, hasCheaperLockedRoute } from "../utils/recipes";
import { AcquisitionRouteOption, routeLabels } from "./AcquisitionRouteOption";
import { RouteIcon } from "./RouteIcon";
import { formatRoundedRoubles } from "../utils/formatters";

export interface RouteChoice {
	base: AcquisitionPlan;
	owned: boolean;
	ownedCost: number | null;
}

export function RouteSelector({
	plan,
	item,
	routeContext,
	onSelect,
	onOpen,
	changedFromBase = false,
	bestRouteKey,
	choice,
}: {
	plan: AcquisitionPlan;
	item?: ItemSummary;
	routeContext: RouteContext;
	onSelect: (routeKey: string) => void;
	onOpen?: () => void;
	changedFromBase?: boolean;
	bestRouteKey?: string;
	choice?: RouteChoice;
}) {
	const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const layerRef = useRef<HTMLSpanElement>(null);
	// Inside a modal dialog the picker must render within it: the dialog blocks pointer
	// events outside its own DOM and closes on outside presses.
	const [portalContainer, setPortalContainer] = useState<Element | null>(null);
	const descriptionId = useId();
	const base = choice?.base ?? plan;
	const routes = getAcquisitionRoutes(base).filter((route) => !choice || route.method !== "sell");
	const alternativeCount = base.alternatives.length;
	const lockedCount = base.lockedAlternatives?.length ?? 0;
	const automaticFallback = !changedFromBase && hasCheaperLockedRoute(plan);
	const recommendedRouteKey = bestRouteKey ?? acquisitionRouteKey(plan);
	const routeDescription = [
		choice?.owned
			? "Already owned"
			: plan.method === "unavailable"
				? "No available route"
				: `${routeLabels[plan.method]} · ${changedFromBase ? "selected manually" : "recommended"}`,
		alternativeCount > 0
			? `${alternativeCount} alternative${alternativeCount === 1 ? "" : "s"} available`
			: "No other available routes",
		...(lockedCount > 0 ? [`${lockedCount} locked source${lockedCount === 1 ? "" : "s"}`] : []),
		...(automaticFallback ? ["Using this route because a cheaper source is locked"] : []),
		"Open to compare sources",
	].join(". ");

	// A transformed ancestor (the centred dialog) re-anchors `position: fixed`; shift the
	// layer back so it covers the viewport and picker coordinates stay viewport-relative.
	useLayoutEffect(() => {
		const layer = layerRef.current;
		if (!position || !layer) return;
		layer.style.translate = "";
		const rect = layer.getBoundingClientRect();
		if (rect.left !== 0 || rect.top !== 0) layer.style.translate = `${-rect.left}px ${-rect.top}px`;
	}, [position, portalContainer]);

	useEffect(() => {
		if (!position) return;
		const close = (event: MouseEvent) => {
			if (!(event.target as HTMLElement).closest("[data-route-selector]")) setPosition(null);
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setPosition(null);
		};
		const scroll = (event: Event) => {
			if (event.target instanceof Element && event.target.closest("[data-route-selector]")) return;
			setPosition(null);
		};
		const resize = () => setPosition(null);
		window.addEventListener("mousedown", close);
		window.addEventListener("keydown", escape);
		window.addEventListener("scroll", scroll, true);
		window.addEventListener("resize", resize);
		return () => {
			window.removeEventListener("mousedown", close);
			window.removeEventListener("keydown", escape);
			window.removeEventListener("scroll", scroll, true);
			window.removeEventListener("resize", resize);
		};
	}, [position]);

	return (
		<>
			<span id={descriptionId} className="sr-only">
				{routeDescription}
			</span>
			<button
				ref={buttonRef}
				type="button"
				data-route-selector
				data-isolated-hover="true"
				aria-expanded={position !== null}
				aria-label={`Choose acquisition route for ${item?.name ?? "item"}`}
				title={routeDescription}
				aria-describedby={descriptionId}
				onClick={(event) => {
					event.preventDefault();
					event.stopPropagation();
					if (position) return setPosition(null);
					const rect = buttonRef.current?.getBoundingClientRect();
					if (!rect) return;
					onOpen?.();
					setPortalContainer(buttonRef.current?.closest('[role="dialog"]') ?? document.body);
					setPosition({
						left: Math.min(rect.right + 6, window.innerWidth - 330),
						top: Math.max(
							8,
							Math.min(
								rect.top,
								window.innerHeight - Math.max(160, routes.length * 42 + lockedCount * 84 + (choice ? 60 : 0)) - 16,
							),
						),
					});
				}}
				className="relative z-10 size-8 shrink-0 self-center overflow-hidden rounded-md bg-highlight/5 outline-none ring-inset ring-highlight/30 hover:bg-highlight/10 hover:ring-1 focus-visible:ring-1 focus-visible:ring-brand"
			>
				<RouteIcon
					method={plan.method}
					rowRail
					switchable
					changedFromBase={changedFromBase}
					automaticFallback={automaticFallback}
					title={routeDescription}
				/>
			</button>
			{position &&
				portalContainer &&
				createPortal(
					<span ref={layerRef} className="pointer-events-none fixed left-0 top-0 z-[129] block h-dvh w-screen">
						<button
							type="button"
							data-isolated-hover="true"
							aria-label="Close acquisition route picker"
							className="pointer-events-auto absolute inset-0 cursor-default bg-transparent"
							onMouseDown={(event) => {
								event.preventDefault();
								event.stopPropagation();
								setPosition(null);
							}}
						/>
						<span
							data-route-selector
							data-isolated-hover="true"
							className="pointer-events-auto absolute z-[1] space-y-1 block w-[320px] overflow-y-auto overscroll-contain rounded-md border border-highlight/15 bg-[var(--background)] p-1 shadow-[0_18px_55px_color-mix(in_oklab,_var(--shadow)_80%,_transparent)]"
							style={{
								left: Math.max(8, position.left),
								top: position.top,
								maxHeight: `calc(100dvh - ${position.top + 8}px)`,
							}}
						>
							{choice && (
								<button
									type="button"
									aria-pressed={choice.owned}
									className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs hover:bg-highlight/10 aria-pressed:bg-brand/15"
									onClick={() => {
										onSelect(choice.owned ? acquisitionRouteKey(base) : "owned");
										setPosition(null);
									}}
								>
									<RouteIcon method="sell" inline title="Already owned" />
									<span className="flex-1 font-semibold">
										I own this
										<span className="block text-[10px] font-normal text-muted-foreground">
											{plan.isTool ? "Reusable tool · excluded from cost" : "Use net sale value for the full quantity"}
										</span>
									</span>
									{!plan.isTool && (
										<span className="font-mono text-brand">
											{choice.ownedCost === null ? "Unpriced" : formatRoundedRoubles(choice.ownedCost)}
										</span>
									)}
								</button>
							)}
							{[...routes, ...(base.lockedAlternatives ?? [])].map((route, index) => {
								const key = acquisitionRouteKey(route);
								const selected = !choice?.owned && key === acquisitionRouteKey(plan);
								const current = selected && choice;
								const locks = current ? plan.lockReasons : "lockReasons" in route ? route.lockReasons : undefined;
								const unitPrice = current
									? plan.totalCost === null || plan.quantity <= 0
										? null
										: plan.totalCost / plan.quantity
									: "lockReasons" in route
										? (route.estimatedUnitPrice ?? null)
										: plan.quantity > 0
											? route.totalCost / plan.quantity
											: null;
								return (
									<AcquisitionRouteOption
										key={`${key}:${index}`}
										route={{ ...route, lockReasons: locks?.length ? locks : undefined }}
										unitPrice={unitPrice}
										priceTitle={
											locks?.length && unitPrice !== null ? "Estimated unit price; route is locked" : undefined
										}
										item={item}
										routeContext={routeContext}
										selected={selected}
										best={key === recommendedRouteKey}
										onSelect={() => {
											if (!selected) onSelect(key);
											setPosition(null);
										}}
									/>
								);
							})}
						</span>
					</span>,
					portalContainer,
				)}
		</>
	);
}

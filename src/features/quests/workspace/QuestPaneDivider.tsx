import { paneDrag, snapReady, SNAP_DELAY_MS, type PaneLayout } from "./pane-drag";
import { GripVertical } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

export function QuestPaneDivider({
	size,
	label,
	layout,
	onResize,
	onSnap,
}: {
	size: number;
	label: string;
	layout: PaneLayout;
	onResize: (size: number) => void;
	onSnap: (layout: PaneLayout) => void;
}) {
	const drag = useRef<{ id: number; start: number; width: number; minList: number; grid: HTMLElement } | null>(null);
	const pending = useRef<{ target: PaneLayout; since: number; timer: number } | null>(null);
	const [hint, setHint] = useState<{ target: PaneLayout; ready: boolean } | null>(null);
	const split = layout === "split";
	useEffect(
		() => () => {
			if (pending.current) window.clearTimeout(pending.current.timer);
			drag.current?.grid.style.removeProperty("--drag-size");
			drag.current?.grid.style.removeProperty("--edge-offset");
		},
		[],
	);

	function clearTarget() {
		if (pending.current) window.clearTimeout(pending.current.timer);
		pending.current = null;
		setHint(null);
	}
	function reset() {
		drag.current?.grid.style.removeProperty("--drag-size");
		drag.current?.grid.style.removeProperty("--edge-offset");
		drag.current = null;
		clearTarget();
	}
	function move(event: PointerEvent<HTMLDivElement>, finish = false) {
		const current = drag.current;
		if (!current || current.id !== event.pointerId) return;
		const { target, next } = paneDrag(layout, size, current.width, current.minList, event.clientX - current.start);
		const now = performance.now();
		if (finish) {
			const commit = snapReady(target, pending.current, now);
			reset();
			if (target && commit) onSnap(target);
			else if (split && next !== size) onResize(next);
			return;
		}
		if (split) current.grid.style.setProperty("--drag-size", String(next));
		else {
			const dx = event.clientX - current.start;
			const offset =
				layout === "full" ? Math.min(current.minList, Math.max(0, dx)) : Math.max(-current.width / 3, Math.min(0, dx));
			current.grid.style.setProperty("--edge-offset", offset + "px");
		}
		if (target === (pending.current?.target ?? null)) return;
		clearTarget();
		if (target) {
			setHint({ target, ready: false });
			pending.current = {
				target,
				since: now,
				timer: window.setTimeout(() => setHint({ target, ready: true }), SNAP_DELAY_MS),
			};
		}
	}
	return (
		<div
			role="separator"
			aria-label={split ? label + " width" : "Restore split view for " + label.toLowerCase()}
			aria-orientation="vertical"
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={split ? Math.round(size * 100) : layout === "full" ? 100 : 0}
			tabIndex={0}
			title={
				split
					? "Drag to resize. Hold past halfway to hide or maximize. Double-click to reset."
					: "Drag inward and hold to restore split view, or press Enter."
			}
			className={cn(
				"group absolute z-20 hidden w-3 touch-none cursor-col-resize select-none items-center justify-center outline-none lg:flex",
				split
					? "inset-y-0 left-[var(--list-edge)] -translate-x-1/2"
					: "top-1/2 h-28 -translate-y-1/2 translate-x-[var(--edge-offset,0px)]",
				layout === "hidden" && "right-3",
				layout === "full" && "left-0",
			)}
			onPointerDown={(event) => {
				if (event.button !== 0 || drag.current) return;
				const handle = event.currentTarget;
				const grid = handle.parentElement!;
				const minList = handle.firstElementChild!.getBoundingClientRect().width;
				const width = grid.getBoundingClientRect().width;
				const range = (width * 2) / 3 - minList;
				if (range <= 0) return;
				event.preventDefault();
				handle.setPointerCapture(event.pointerId);
				drag.current = { id: event.pointerId, start: event.clientX, width, minList, grid };
			}}
			onPointerMove={(event) => move(event)}
			onPointerUp={(event) => move(event, true)}
			onLostPointerCapture={(event) => {
				if (drag.current?.id !== event.pointerId) return;
				reset();
			}}
			onDoubleClick={() => (split ? onResize(1) : onSnap("split"))}
			onKeyDown={(event) => {
				if (!split) {
					if (
						event.key === "Enter" ||
						event.key === " " ||
						event.key === (layout === "hidden" ? "ArrowLeft" : "ArrowRight")
					) {
						event.preventDefault();
						onSnap("split");
					}
					return;
				}
				const step = event.shiftKey ? 0.25 : 0.05;
				if (event.ctrlKey && event.key === "ArrowLeft") onSnap("full");
				else if (event.ctrlKey && event.key === "ArrowRight") onSnap("hidden");
				else if (event.key === "ArrowLeft") onResize(Math.min(1, size + step));
				else if (event.key === "ArrowRight") onResize(Math.max(0, size - step));
				else if (event.key === "Home") onResize(0);
				else if (event.key === "End") onResize(1);
				else return;
				event.preventDefault();
			}}
		>
			{/* Measure the existing responsive list minimum without duplicating its CSS breakpoints. */}
			<span aria-hidden className="pointer-events-none invisible absolute w-[var(--quest-list-width)]" />
			<span className="absolute inset-y-0 w-0.5 group-hover:bg-brand/60 group-focus-visible:bg-brand group-active:bg-brand" />
			<span className="relative flex h-12 w-3 items-center justify-center rounded-full border border-highlight/20 bg-surface-raised text-muted-foreground group-hover:border-brand group-hover:text-brand group-focus-visible:text-brand">
				<GripVertical size={12} />
			</span>
			{hint && (
				<span
					className={cn(
						"pointer-events-none absolute top-[60%] whitespace-nowrap rounded border border-brand/40 bg-card px-3 py-2 text-xs font-medium text-brand shadow-lg",
						layout === "hidden" && "right-5",
						layout === "full" && "left-5",
					)}
				>
					{hint.ready ? "Release" : "Hold"}{" "}
					{hint.target === "split"
						? "to restore split view"
						: hint.target === "full"
							? "for full width"
							: "to hide " + label.toLowerCase()}
				</span>
			)}
		</div>
	);
}

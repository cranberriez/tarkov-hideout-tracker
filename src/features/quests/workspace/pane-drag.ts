export type PaneLayout = "hidden" | "split" | "full";
export const SNAP_DELAY_MS = 300;

// Each outer gap is shared by the split limit and its adjacent edge.
// Crossing the midpoint proposes a change. Only release after holding commits it.
export function paneDrag(layout: PaneLayout, size: number, width: number, minList: number, deltaX: number) {
	const maxList = (width * 2) / 3;
	const range = maxList - minList;
	const leftThreshold = minList / 2;
	const rightThreshold = (width - maxList) / 2;
	if (layout !== "split") {
		const restore = layout === "full" ? deltaX > leftThreshold : -deltaX > rightThreshold;
		return { target: restore ? ("split" as const) : null, next: size };
	}
	const left = maxList - size * range + deltaX;
	const target = left < leftThreshold ? ("full" as const) : left > width - rightThreshold ? ("hidden" as const) : null;
	return { target, next: Math.max(0, Math.min(1, (maxList - left) / range)) };
}

export function snapReady(
	target: PaneLayout | null,
	pending: { target: PaneLayout; since: number } | null,
	now: number,
) {
	return !!pending && pending.target === target && now - pending.since >= SNAP_DELAY_MS;
}

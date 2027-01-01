"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppPreferencesStore } from "@/lib/stores/useAppPreferencesStore";

interface HoverPreview {
	position: { left: number; placeAbove: boolean; verticalOffset: number };
	width: number;
	content: ReactNode;
}

interface HoverRequest extends HoverPreview {
	key: string;
	clientX: number;
	clientY: number;
	phase: "waiting" | "ring" | "card";
	timer?: ReturnType<typeof setTimeout>;
}

interface ShowHoverPreview {
	key: string;
	content: ReactNode;
	clientX: number;
	clientY: number;
	width?: number;
	prepare?: () => Promise<unknown>;
}

interface HoverPreviewController {
	show: (options: ShowHoverPreview) => void;
	close: () => void;
}

const HoverPreviewContext = createContext<HoverPreviewController | null>(null);

const RING_DELAY_MS = 100;
const RING_DURATION_MS = 500;

function positionPreview(
	clientX: number,
	clientY: number,
	requestedWidth: number,
): Pick<HoverPreview, "position" | "width"> {
	const gap = 12;
	const width = Math.min(requestedWidth, window.innerWidth - 16);
	const preferredLeft = clientX + gap + width <= window.innerWidth - 8 ? clientX + gap : clientX - width - gap;
	const placeAbove = clientY > window.innerHeight / 2;
	return {
		width,
		position: {
			left: Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8)),
			placeAbove,
			verticalOffset: placeAbove ? window.innerHeight - clientY + gap : clientY + gap,
		},
	};
}

/** Image failures leave the preview usable with its existing placeholder. */
export function preloadHoverImage(src?: string | null): Promise<void> {
	if (!src) return Promise.resolve();
	return new Promise((resolve) => {
		const image = new window.Image();
		image.onload = () => resolve();
		image.onerror = () => resolve();
		image.src = src;
		if (image.complete) resolve();
	});
}

export function HoverPreviewProvider({ children }: { children: ReactNode }) {
	const [activePreview, setActivePreview] = useState<HoverRequest | null>(null);
	const request = useRef<HoverRequest | null>(null);
	const touchInput = useRef(false);
	const hoverCards = useAppPreferencesStore((state) => state.hoverCards);
	const close = useCallback(() => {
		clearTimeout(request.current?.timer);
		request.current = null;
		setActivePreview(null);
	}, []);
	const show = useCallback(
		({ key, content, clientX, clientY, width = 320, prepare }: ShowHoverPreview) => {
			if (touchInput.current || !hoverCards) return;
			const placement = { ...positionPreview(clientX, clientY, width), content, clientX, clientY };
			const current = request.current;
			if (current?.key === key) {
				Object.assign(current, placement);
				if (current.phase !== "waiting") setActivePreview({ ...current });
				return;
			}
			close();
			const next: HoverRequest = { key, ...placement, phase: "waiting" };
			request.current = next;
			next.timer = setTimeout(() => {
				next.phase = "ring";
				setActivePreview({ ...next });
				// Warm images opportunistically. The card never waits for the network.
				if (prepare)
					void Promise.resolve()
						.then(prepare)
						.catch(() => undefined);
				next.timer = setTimeout(() => {
					next.phase = "card";
					setActivePreview({ ...next });
				}, RING_DURATION_MS);
			}, RING_DELAY_MS);
		},
		[close, hoverCards],
	);

	useEffect(() => close, [close, hoverCards]);
	useEffect(() => {
		const onPointer = (event: PointerEvent) => {
			touchInput.current = event.pointerType === "touch";
			if (touchInput.current) close();
		};
		const onKeyDown = () => {
			touchInput.current = false;
		};
		document.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
		document.addEventListener("pointermove", onPointer, { capture: true, passive: true });
		document.addEventListener("keydown", onKeyDown, { capture: true });
		return () => {
			document.removeEventListener("pointerdown", onPointer, { capture: true });
			document.removeEventListener("pointermove", onPointer, { capture: true });
			document.removeEventListener("keydown", onKeyDown, { capture: true });
		};
	}, [close]);
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") close();
		};
		const onScroll = () => close();
		document.addEventListener("keydown", onKeyDown);
		window.addEventListener("scroll", onScroll, { capture: true, passive: true });
		return () => {
			document.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("scroll", onScroll, { capture: true });
		};
	}, [close]);

	const controller = useMemo(() => ({ show, close }), [show, close]);
	return (
		<HoverPreviewContext.Provider value={controller}>
			{children}
			{activePreview &&
				hoverCards &&
				createPortal(
					activePreview.phase === "ring" ? (
						<svg
							aria-hidden="true"
							width="14"
							height="14"
							viewBox="0 0 14 14"
							fill="none"
							className="pointer-events-none fixed z-[120] -rotate-90"
							style={{
								left: Math.min(activePreview.clientX + 12, window.innerWidth - 16),
								top: Math.min(activePreview.clientY + 16, window.innerHeight - 16),
							}}
						>
							<circle cx="7" cy="7" r="5" stroke="black" strokeWidth="4" />
							<circle cx="7" cy="7" r="5" stroke="gray" strokeWidth="2" />
							<circle
								cx="7"
								cy="7"
								r="5"
								stroke="white"
								strokeWidth="2"
								pathLength="1"
								strokeDasharray="1"
								strokeDashoffset="1"
							>
								<animate
									attributeName="stroke-dashoffset"
									from="1"
									to="0"
									dur={`${RING_DURATION_MS}ms`}
									fill="freeze"
								/>
							</circle>
						</svg>
					) : (
						<div
							key={activePreview.key}
							inert
							className="pointer-events-none [&_*]:pointer-events-none! motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150 fixed z-[120] flex max-w-[calc(100vw-16px)] items-stretch gap-2 text-left"
							style={{
								left: activePreview.position.left,
								width: activePreview.width,
								...(activePreview.position.placeAbove
									? { bottom: activePreview.position.verticalOffset }
									: { top: activePreview.position.verticalOffset }),
							}}
						>
							{activePreview.content}
						</div>
					),
					document.body,
				)}
		</HoverPreviewContext.Provider>
	);
}

export function useHoverPreview() {
	const controller = useContext(HoverPreviewContext);
	if (!controller) throw new Error("useHoverPreview must be used inside HoverPreviewProvider");
	return controller;
}

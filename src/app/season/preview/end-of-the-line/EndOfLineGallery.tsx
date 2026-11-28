"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Grid3X3, Maximize, Minimize, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { RemoteImage } from "../../components/RemoteImage";

export type PreviewPhoto = {
	src: string;
	thumbnail: string;
	label: string;
	date: string;
	dateLabel: string;
	credit: { href: string; description?: string };
};

const controlClass =
	"inline-flex size-10 items-center justify-center gap-1 rounded-md bg-surface-raised text-xs font-semibold transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-ring sm:h-auto sm:min-h-9 sm:w-auto sm:px-2.5 sm:py-1.5";

export function EndOfLineGallery({ photos }: { photos: PreviewPhoto[] }) {
	const [selected, setSelected] = useState(0);

	function step(offset: number) {
		setSelected((index) => (index + offset + photos.length) % photos.length);
	}

	const viewerProps = { photos, selected, setSelected, step };
	return (
		<Dialog>
			<section aria-labelledby="end-of-line-gallery" className="rounded-lg bg-card p-3 sm:p-5">
				<GalleryViewer
					{...viewerProps}
					title={
						<h2 id="end-of-line-gallery" className="text-lg font-semibold sm:text-xl">
							Full gallery
						</h2>
					}
					fullscreenControl={
						<DialogTrigger asChild>
							<button type="button" className={controlClass} aria-label="Fullscreen">
								<Maximize aria-hidden className="size-4" /> <span className="hidden sm:inline">Fullscreen</span>
							</button>
						</DialogTrigger>
					}
				/>
			</section>
			<DialogContent
				showCloseButton={false}
				aria-describedby={undefined}
				className="top-0 left-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-0 bg-background p-3 data-[state=open]:animate-none data-[state=closed]:animate-none sm:p-5"
			>
				<GalleryViewer
					{...viewerProps}
					fullscreen
					title={<DialogTitle className="text-lg font-semibold">End of the Line gallery</DialogTitle>}
					fullscreenControl={
						<DialogClose asChild>
							<button type="button" className={controlClass} aria-label="Exit fullscreen">
								<Minimize aria-hidden className="size-4" /> <span className="hidden sm:inline">Exit fullscreen</span>
							</button>
						</DialogClose>
					}
				/>
			</DialogContent>
		</Dialog>
	);
}

function GalleryViewer({
	photos,
	selected,
	setSelected,
	step,
	title,
	fullscreenControl,
	fullscreen = false,
}: {
	photos: PreviewPhoto[];
	selected: number;
	setSelected: (index: number) => void;
	step: (offset: number) => void;
	title: ReactNode;
	fullscreenControl: ReactNode;
	fullscreen?: boolean;
}) {
	const [showGrid, setShowGrid] = useState(false);
	const rail = useRef<HTMLDivElement>(null);
	const selectedThumb = useRef<HTMLButtonElement>(null);
	const touch = useRef<{ x: number; y: number } | null>(null);
	const swiped = useRef(false);
	const photo = photos[selected];

	useEffect(() => {
		const list = rail.current;
		const button = selectedThumb.current;
		if (!list || !button) return;
		const frame = list.getBoundingClientRect();
		const item = button.getBoundingClientRect();
		list.scrollBy({ top: Math.min(0, item.top - frame.top) + Math.max(0, item.bottom - frame.bottom) });
	}, [selected, showGrid]);

	return (
		<div
			className={cn(
				"grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-3",
				fullscreen && "h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto_auto] sm:grid-rows-[auto_minmax(0,1fr)_auto]",
			)}
		>
			<div className="col-start-1 row-start-1 min-w-0">{title}</div>
			<div className="col-start-2 row-start-1 flex items-center gap-2 sm:col-start-3">
				<button
					type="button"
					className={cn(controlClass, "lg:hidden")}
					aria-label={showGrid ? "Close grid" : "View grid"}
					aria-expanded={showGrid}
					onClick={() => setShowGrid(!showGrid)}
				>
					{showGrid ? <X aria-hidden className="size-4" /> : <Grid3X3 aria-hidden className="size-4" />}
					<span className="hidden sm:inline">{showGrid ? "Close grid" : "View grid"}</span>
				</button>
				{fullscreenControl}
			</div>
			<div
				className={cn(
					"col-span-full row-start-2 grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1fr)_10rem]",
					fullscreen && "min-h-0 grid-rows-[minmax(0,1fr)] self-stretch",
				)}
			>
				<a
					href={photo.src}
					target="_blank"
					rel="noreferrer"
					aria-label={`Open full-size image: ${photo.label}`}
					className={cn(
						"block min-h-0 touch-pan-y overflow-hidden rounded-md bg-background focus-visible:outline-2 focus-visible:outline-ring",
						fullscreen ? "h-full" : "aspect-video",
						showGrid && "hidden lg:block",
					)}
					onTouchStart={(event) => {
						swiped.current = false;
						const start = event.touches[0];
						touch.current = event.touches.length === 1 ? { x: start.clientX, y: start.clientY } : null;
					}}
					onTouchCancel={() => {
						touch.current = null;
					}}
					onTouchEnd={(event) => {
						const start = touch.current;
						const end = event.changedTouches[0];
						touch.current = null;
						if (!start || !end || event.touches.length > 0) return;
						const horizontal = end.clientX - start.x;
						const vertical = end.clientY - start.y;
						if (Math.abs(horizontal) < 45 || Math.abs(horizontal) <= Math.abs(vertical)) return;
						swiped.current = true;
						step(horizontal < 0 ? 1 : -1);
					}}
					onClick={(event) => {
						if (swiped.current && event.detail !== 0) event.preventDefault();
						swiped.current = false;
					}}
				>
					<RemoteImage
						key={photo.src}
						src={photo.src}
						alt={photo.label}
						className="size-full select-none object-contain"
					/>
				</a>
				<div className={cn("relative min-h-0 min-w-0 lg:block", !showGrid && "hidden")}>
					<div
						ref={rail}
						role="group"
						aria-label="Screenshot thumbnails"
						className={cn(
							"gap-2 overflow-y-auto p-1 lg:absolute lg:inset-0 lg:flex lg:flex-col",
							showGrid ? "grid grid-cols-3 sm:grid-cols-4" : "hidden",
							fullscreen ? "max-h-full" : "max-h-[60dvh] lg:max-h-none",
						)}
					>
						{photos.map((item, index) => (
							<button
								key={item.src}
								ref={index === selected ? selectedThumb : undefined}
								type="button"
								aria-label={`Show ${item.label}, ${item.dateLabel}`}
								aria-pressed={index === selected}
								onClick={() => {
									setSelected(index);
									setShowGrid(false);
								}}
								className={cn(
									"aspect-video w-full shrink-0 overflow-hidden rounded-sm bg-background focus-visible:outline-2 focus-visible:outline-ring",
									index === selected ? "ring-2 ring-brand" : "opacity-75 hover:opacity-100",
								)}
							>
								<RemoteImage src={item.thumbnail} alt="" className="size-full object-cover" />
							</button>
						))}
					</div>
				</div>
			</div>
			<div className="col-span-full row-start-3 grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:flex">
				<button type="button" className={controlClass} aria-label="Previous image" onClick={() => step(-1)}>
					<ChevronLeft aria-hidden className="size-5 sm:size-4" /> <span className="hidden sm:inline">Previous</span>
				</button>
				<span aria-live="polite" className="min-w-10 text-center text-xs tabular-nums text-muted-foreground">
					{selected + 1} / {photos.length}
				</span>
				<button type="button" className={controlClass} aria-label="Next image" onClick={() => step(1)}>
					<span className="hidden sm:inline">Next</span> <ChevronRight aria-hidden className="size-5 sm:size-4" />
				</button>
			</div>
			<div className="col-span-full row-start-4 flex min-h-5 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground sm:row-start-3">
				<p>
					<span className="font-medium text-foreground">{photo.label}</span>
					{" · "}
					<time dateTime={photo.date}>{photo.dateLabel}</time>
					{photo.credit.description && <> · {photo.credit.description}</>}
				</p>
				<a
					href={photo.credit.href}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 underline underline-offset-4"
				>
					Image source <ArrowUpRight aria-hidden className="size-3" />
				</a>
			</div>
		</div>
	);
}

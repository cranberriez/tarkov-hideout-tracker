"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { RemoteImage } from "./RemoteImage";

export type SeasonMedia = {
	thumbnail: string;
	label: string;
} & ({ kind: "image"; src: string; credit?: { href: string; description?: string } } | { kind: "video"; href: string });

export type SeasonMediaGroup = { label: string; media: SeasonMedia[] };

const ROTATION_MS = 5_000;
const SELECTION_PAUSE_MS = 30_000;

export function SeasonMediaGroups({ groups, wide }: { groups: SeasonMediaGroup[]; wide: boolean }) {
	const [selected, setSelected] = useState(0);
	const group = groups[selected];
	return (
		<div className="min-w-0 space-y-2">
			<div role="group" aria-label="Teaser and screenshot albums" className="flex flex-wrap gap-2">
				{groups.map(({ label }, index) => (
					<button
						key={label}
						type="button"
						aria-pressed={selected === index}
						onClick={() => setSelected(index)}
						className={cn(
							"rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-ring",
							selected === index
								? "bg-surface-raised text-foreground"
								: "bg-background text-muted-foreground hover:text-foreground",
						)}
					>
						{label}
					</button>
				))}
			</div>
			<SeasonMediaGallery key={group.label} media={group.media} wide={wide} />
		</div>
	);
}

export function SeasonMediaGallery({ media, wide }: { media: SeasonMedia[]; wide: boolean }) {
	const gallery = useRef<HTMLDivElement>(null);
	const [selected, setSelected] = useState(0);
	const [visible, setVisible] = useState(false);
	const [autoplay, setAutoplay] = useState(true);
	const [resumeAt, setResumeAt] = useState(0);
	const canRotate = media.length > 1 && media.every((item) => item.kind === "image");

	useEffect(() => {
		const element = gallery.current;
		if (!canRotate || !element) return;
		const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
		observer.observe(element);
		return () => observer.disconnect();
	}, [canRotate]);

	useEffect(() => {
		if (!canRotate || !visible || !autoplay) return;
		const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
		let timer: number | undefined;
		const schedule = () => {
			window.clearTimeout(timer);
			if (motion.matches) return;
			timer = window.setTimeout(
				() => setSelected((index) => (index + 1) % media.length),
				Math.max(ROTATION_MS, resumeAt - Date.now()),
			);
		};
		schedule();
		motion.addEventListener("change", schedule);
		return () => {
			window.clearTimeout(timer);
			motion.removeEventListener("change", schedule);
		};
	}, [autoplay, canRotate, media.length, resumeAt, selected, visible]);

	const active = media[selected];
	const isVideo = active.kind === "video";
	const previewUrl = isVideo ? active.thumbnail : active.src;

	return (
		<div ref={gallery} className="min-w-0 space-y-2">
			<a
				href={isVideo ? active.href : active.src}
				target="_blank"
				rel="noreferrer"
				aria-label={isVideo ? `Watch ${active.label} on X` : `Open full-size image: ${active.label}`}
				className="group relative block aspect-video overflow-hidden rounded-md bg-background focus-visible:outline-2 focus-visible:outline-ring"
			>
				<RemoteImage key={previewUrl} src={previewUrl} alt={active.label} className="size-full object-contain" />
				{isVideo && (
					<span
						aria-hidden
						className="absolute inset-0 m-auto flex h-fit w-fit items-center gap-2 rounded-full bg-black/80 px-3 py-2 text-xs font-semibold text-white group-hover:bg-black"
					>
						<Play className="size-3 fill-white" /> Watch on X
					</span>
				)}
			</a>
			{!isVideo && active.credit && (
				<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
					<p>
						<span className="font-medium text-foreground">{active.label}</span> {active.credit.description}
					</p>
					<a href={active.credit.href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
						Image source
					</a>
				</div>
			)}
			{media.length > 1 && (
				<div className="flex flex-wrap items-center gap-2">
					{media.map((item, index) => (
						<button
							key={item.thumbnail}
							type="button"
							aria-label={`Show ${item.label}`}
							aria-pressed={selected === index}
							onClick={() => {
								setSelected(index);
								setResumeAt(Date.now() + SELECTION_PAUSE_MS);
							}}
							className={cn(
								"relative aspect-video overflow-hidden rounded-sm bg-background outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
								wide ? "w-14 sm:w-16" : "w-12 sm:w-10",
								selected === index ? "ring-2 ring-brand" : "opacity-70 hover:opacity-100",
							)}
						>
							<RemoteImage src={item.thumbnail} alt="" className="size-full object-cover" />
							{item.kind === "video" && (
								<Play aria-hidden className="absolute inset-0 m-auto size-3 fill-white text-white" />
							)}
						</button>
					))}
					{canRotate && (
						<button
							type="button"
							onClick={() => {
								setAutoplay(!autoplay);
								setResumeAt(0);
							}}
							aria-label={autoplay ? "Pause slideshow" : "Resume slideshow"}
							className="ml-auto rounded-sm p-1.5 text-muted-foreground hover:text-foreground motion-reduce:hidden"
						>
							{autoplay ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
						</button>
					)}
				</div>
			)}
		</div>
	);
}

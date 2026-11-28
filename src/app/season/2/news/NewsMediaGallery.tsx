"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { RemoteImage } from "../../components/RemoteImage";
import type { NewsMedia } from "./articles";

const ROTATION_MS = 5_000;
const SELECTION_PAUSE_MS = 30_000;

export function NewsMediaGallery({ media }: { media: NewsMedia[] }) {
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

	return (
		<div ref={gallery} className="min-w-0 space-y-2">
			{active.kind === "image" ? (
				<a
					href={active.src}
					target="_blank"
					rel="noreferrer"
					aria-label={`Open full-size image: ${active.label}`}
					className="block aspect-video overflow-hidden rounded-md bg-background focus-visible:outline-2 focus-visible:outline-ring"
				>
					<RemoteImage key={active.src} src={active.src} alt={active.label} className="size-full object-contain" />
				</a>
			) : (
				<video
					key={active.src}
					src={active.src}
					poster={active.thumbnail}
					aria-label={active.label}
					controls
					playsInline
					preload="none"
					className="aspect-video w-full rounded-md bg-background object-contain"
				/>
			)}
			{media.length > 1 && (
				<div className="flex flex-wrap items-center gap-2">
					{media.map((item, index) => (
						<button
							key={item.src}
							type="button"
							aria-label={`Show ${item.label}`}
							aria-pressed={selected === index}
							onClick={() => {
								setSelected(index);
								setResumeAt(Date.now() + SELECTION_PAUSE_MS);
							}}
							className={cn(
								"relative aspect-video w-12 overflow-hidden rounded-sm bg-background outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring sm:w-10",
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

"use client";

import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Images } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { RemoteImage } from "../../components/RemoteImage";
import { PREVIEW_POSTS, type PreviewPost } from "../preview-gallery";

export function SeasonTwoGallery() {
	return (
		<ul aria-label="UNTAR Control previews" className="mt-auto grid w-full max-w-80 grid-cols-3 gap-2 pt-1">
			{PREVIEW_POSTS.map((post) => (
				<li key={post.source}>
					<PreviewGroup post={post} />
				</li>
			))}
		</ul>
	);
}

function PreviewGroup({ post }: { post: PreviewPost }) {
	const [index, setIndex] = useState(0);
	const { context, images, source, title } = post;
	const image = images[index];
	const step = (delta: number) => setIndex((current) => (current + delta + images.length) % images.length);

	return (
		<Dialog onOpenChange={(open) => open && setIndex(0)}>
			<DialogTrigger asChild>
				<button
					type="button"
					aria-label={`Open ${title} gallery`}
					className="group relative block aspect-[8/5] w-full overflow-hidden rounded-md bg-untar-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
				>
					<RemoteImage src={images[0].url} alt="" className="size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
					{images.length > 1 && (
						<span className="absolute right-1 top-1 flex items-center gap-1 rounded-sm bg-untar-surface/85 px-1.5 py-0.5 text-xs font-semibold text-untar-ink">
							<Images aria-hidden className="size-3" />
							{images.length}
						</span>
					)}
				</button>
			</DialogTrigger>
			<DialogContent
				aria-describedby={undefined}
				className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto border-none bg-untar-surface text-untar-ink"
				onKeyDown={(event) => {
					if (images.length < 2) return;
					if (event.key === "ArrowRight") step(1);
					if (event.key === "ArrowLeft") step(-1);
				}}
			>
				<DialogTitle className="px-4 pb-2 pt-4 pr-12 text-sm">{title}</DialogTitle>
				<RemoteImage
					key={image.url}
					src={image.url}
					alt={image.title ?? `${title}, image ${index + 1}`}
					loading="eager"
					className="max-h-[65dvh] w-full object-contain"
				/>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
					{images.length > 1 && (
						<div className="flex items-center gap-1">
							<button type="button" onClick={() => step(-1)} aria-label="Previous image" className="rounded p-2 hover:bg-untar-ink/10">
								<ChevronLeft aria-hidden className="size-4" />
							</button>
							<span aria-live="polite" className="tabular-nums text-untar-ink/70">{index + 1} / {images.length}</span>
							<button type="button" onClick={() => step(1)} aria-label="Next image" className="rounded p-2 hover:bg-untar-ink/10">
								<ChevronRight aria-hidden className="size-4" />
							</button>
						</div>
					)}
					{image.title && <span className="text-untar-ink/85">{image.title}</span>}
					{context && (
						<a href={context.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-untar-ink/85 underline-offset-4 hover:underline">
							{context.text} <ArrowUpRight aria-hidden className="size-3 shrink-0" />
						</a>
					)}
					<a href={source} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-untar-ink/85 hover:text-untar">
						View on X <ArrowUpRight aria-hidden className="size-4" />
					</a>
				</div>
			</DialogContent>
		</Dialog>
	);
}

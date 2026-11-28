import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Play } from "lucide-react";
import { SEASONS_PATH } from "@/lib/cfg/seasons";
import { SeasonMediaGallery } from "../../components/SeasonMediaGallery";
import { EndOfLineGallery, type PreviewPhoto } from "./EndOfLineGallery";
import preview from "./end-of-the-line-page.json";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const dates = [...new Set([...preview.timeline, ...preview.groups, ...preview.videos].map(({ date }) => date))].sort(
	(first, second) => second.localeCompare(first),
);
const screenshotGroups = preview.groups.map((group) => ({
	...group,
	photos: group.images.map((image, index): PreviewPhoto => ({
		src: image.url,
		thumbnail: image.url.replace(/name=orig$/, "name=small"),
		label: image.title ?? `Screenshot ${index + 1}`,
		date: group.date,
		dateLabel: dateFormat.format(new Date(group.date)),
		credit: { href: image.sourceUrl, description: "description" in image ? image.description : undefined },
	})),
}));
const allPhotos = screenshotGroups.flatMap((group) => group.photos);

export const metadata: Metadata = {
	title: `${preview.title} Preview`,
	description: "Dated updates, screenshots, and the original sources for Escape from Tarkov’s End of the Line preview.",
	alternates: { canonical: "/season/preview/end-of-the-line" },
};

export default function Page() {
	return (
		<main className="container mx-auto space-y-6 px-4 py-6 sm:px-6">
			<Link
				href={SEASONS_PATH}
				className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
			>
				<ArrowLeft aria-hidden className="size-4" /> Seasons
			</Link>
			<header className="space-y-3 bg-linear-to-r from-[#352c1e] to-[#241f18] p-5 text-[#e3d1aa] sm:p-8">
				<p className="text-xs font-medium">
					Updated <PreviewDate date={preview.asOf} />
				</p>
				<h1 className="text-3xl font-bold sm:text-4xl">{preview.title}</h1>
				<p className="text-sm leading-relaxed sm:text-base">{preview.overview.summary}</p>
				<p className="text-sm leading-relaxed text-[#d3bb95]">{preview.overview.unknown}</p>
			</header>
			<EndOfLineGallery photos={allPhotos} />
			<section aria-label="Dated updates" className="space-y-5">
				{dates.map((date) => (
					<DatedPreview key={date} date={date} />
				))}
			</section>
			<section aria-labelledby="preview-references" className="space-y-3">
				<h2 id="preview-references" className="text-xl font-semibold">
					Key sources
				</h2>
				<SourceLinks sources={preview.references.map(({ url, title }) => ({ url, label: title }))} />
			</section>
		</main>
	);
}

function PreviewDate({ date }: { date: string }) {
	return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>;
}

function DatedPreview({ date }: { date: string }) {
	const updates = preview.timeline.filter((entry) => entry.date === date);
	const groups = screenshotGroups.filter((group) => group.date === date);
	const videos = preview.videos.filter((video) => video.date === date);
	const sources = new Map(updates.flatMap((entry) => entry.sources).map((source) => [source.url, source]));

	for (const { source, alternateSources } of [...groups, ...videos]) {
		for (const reference of [source, ...(alternateSources ?? [])]) {
			if (!sources.has(reference.url)) sources.set(reference.url, { url: reference.url, label: reference.publisher });
		}
	}

	return (
		<article id={`update-${date}`} className="space-y-4 rounded-lg bg-card p-4 sm:p-6">
			<p className="text-xs font-semibold text-muted-foreground">
				<PreviewDate date={date} />
			</p>
			{updates.map((entry) => (
				<div key={entry.title} className="max-w-3xl space-y-2">
					<p className="text-xs font-medium text-muted-foreground">{entry.status}</p>
					<h2 className="text-lg font-semibold">{entry.title}</h2>
					<p className="text-sm leading-relaxed text-muted-foreground">{entry.text}</p>
				</div>
			))}
			{groups.length > 0 && (
				<div className={groups.length > 1 ? "grid gap-5 lg:grid-cols-2" : undefined}>
					{groups.map((group) => (
						<section key={group.id} aria-labelledby={group.id} className="min-w-0 space-y-2">
							<h3 id={group.id} className="text-sm font-semibold">
								{group.title}
							</h3>
							{group.description && <p className="text-xs text-muted-foreground">{group.description}</p>}
							<SeasonMediaGallery wide media={group.photos.map((photo) => ({ ...photo, kind: "image" }))} />
						</section>
					))}
				</div>
			)}
			{videos.map((video) => (
				<a
					key={video.id}
					href={video.source.url}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-2 rounded-md bg-surface-raised px-3 py-2 text-sm font-medium hover:text-brand"
				>
					<Play aria-hidden className="size-4 shrink-0" />
					{video.title} on X{" "}
					<span className="text-xs text-muted-foreground">{Math.round(video.durationSeconds)} sec</span>
					<ArrowUpRight aria-hidden className="size-3 shrink-0" />
				</a>
			))}
			<SourceLinks sources={[...sources.values()]} />
		</article>
	);
}

function SourceLinks({ sources }: { sources: { label: string; url: string }[] }) {
	return (
		<ul aria-label="Sources" className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
			{sources.map(({ label, url }) => (
				<li key={url}>
					<a
						href={url}
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-brand"
					>
						{label} <ArrowUpRight aria-hidden className="size-3 shrink-0" />
					</a>
				</li>
			))}
		</ul>
	);
}

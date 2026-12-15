import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { END_OF_THE_LINE_PATH, SEASONS, seasonPath } from "@/lib/cfg/seasons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { mergeEntries, readFeedOrEmpty } from "@/server/season-news/read";
import { NEWS_FEED_NEWS, type SeasonNewsBody } from "@/server/season-news/schemas";
import { NewsEntryControls } from "../../components/NewsEntryControls";
import { SeasonLaunchDate } from "../../components/SeasonLaunchDate";
import { SeasonMediaGallery, SeasonMediaGroups } from "../../components/SeasonMediaGallery";
import { SEASON_TWO_NEWS, type SeasonNewsArticle } from "./articles";

const publishedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const SHORT_SUMMARY_LENGTH = 180;

export const metadata: Metadata = {
	title: "Season 2 News",
	description: "UNTAR Control news, developer previews, and official Escape from Tarkov announcements.",
	// X's video CDN rejects a localhost referrer. Native video has no per-element referrer policy.
	referrer: "no-referrer",
	alternates: { canonical: `${seasonPath("season-2")}/news` },
};

/** Stored entries are read through the tagged cache; publishing refreshes it, the hour covers a lost call. */
export const revalidate = 3600;

export default async function Page() {
	const stored = (await readFeedOrEmpty<SeasonNewsBody>(NEWS_FEED_NEWS)).map(
		({ body, ...entry }): SeasonNewsArticle => ({ ...entry, ...body }),
	);
	const articles = mergeEntries(SEASON_TWO_NEWS, stored);
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<div className="space-y-4">
				<header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
					<h1 className="text-2xl font-semibold">Season 2 news</h1>
					<p className="rounded-md bg-untar px-3 py-1.5 text-base font-semibold text-untar-surface sm:text-lg">
						Release <SeasonLaunchDate season={SEASONS[1]} dateOnly showExactStartNote={false} />
					</p>
				</header>
				{articles.map((article) => (
					<NewsArticle key={article.id} article={article} />
				))}
			</div>
		</main>
	);
}

function NewsArticle({ article }: { article: SeasonNewsArticle }) {
	const { albums, date, id, media, preview, quote, sources, summary, title } = article;
	const sideBySide = Boolean(media?.length && (quote || (summary?.length ?? 0) > SHORT_SUMMARY_LENGTH));
	const updateHref = article.endOfTheLine ? `${END_OF_THE_LINE_PATH}#${article.status ? id : `update-${date}`}` : undefined;
	const gallery = media?.length ? (
		albums ? (
			<SeasonMediaGroups groups={[{ label: "Teaser", media }, ...albums]} wide={!sideBySide} />
		) : (
			<SeasonMediaGallery media={media} wide={!sideBySide} />
		)
	) : null;

	return (
		<article
			id={id}
			aria-labelledby={`${id}-title`}
			className={cn(
				"grid max-h-[95svh] scroll-mt-24 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-y-auto rounded-lg bg-card p-4 text-sm [--season-media-max-height:65svh] sm:p-6",
				sideBySide && "md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-x-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]",
			)}
		>
			{sideBySide && gallery}
			<div className="min-w-0 space-y-3">
				<header className="space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<time dateTime={date} className="text-xs text-muted-foreground">
							{publishedDate.format(new Date(date))}
						</time>
						{preview && <Badge tone="warning">Preview</Badge>}
						{article.status && <NewsEntryControls id={id} status={article.status} endOfTheLine={article.endOfTheLine} />}
					</div>
					<h2 id={`${id}-title`} className="text-lg font-semibold leading-snug">
						{title}
					</h2>
				</header>
				{summary && <p className="leading-relaxed text-muted-foreground">{summary}</p>}
				{quote && (
					<blockquote cite={sources[0].href} className="space-y-4 leading-relaxed text-muted-foreground">
						{quote.split("\n\n").map((paragraph) => (
							<p key={paragraph}>{paragraph}</p>
						))}
					</blockquote>
				)}
			</div>
			{!sideBySide && gallery}
			<div className={cn("flex flex-wrap items-center justify-between gap-2 text-xs", sideBySide && "md:col-span-2")}>
				<ul aria-label="Sources" className="flex flex-wrap items-start gap-x-3 gap-y-2">
					{sources.map(({ label, href }) => (
						<li key={href}>
							<a
								href={href}
								target="_blank"
								rel="noreferrer"
								className="inline-flex items-center gap-1 underline underline-offset-4"
							>
								{label} <ArrowUpRight aria-hidden className="size-3" />
							</a>
						</li>
					))}
				</ul>
				{updateHref && (
					<Link href={updateHref} className="inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:text-brand">
						End of the Line preview <ArrowRight aria-hidden className="size-3" />
					</Link>
				)}
			</div>
		</article>
	);
}

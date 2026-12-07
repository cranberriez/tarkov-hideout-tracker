import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { seasonPath } from "@/lib/cfg/seasons";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { mergeEntries, readFeedOrEmpty } from "@/server/season-news/read";
import { NEWS_FEED_NEWS, type SeasonNewsBody } from "@/server/season-news/schemas";
import { NewsEntryControls } from "../../components/NewsEntryControls";
import { SeasonMediaGallery, SeasonMediaGroups } from "../../components/SeasonMediaGallery";
import { SEASON_TWO_NEWS, type SeasonNewsArticle } from "./articles";

const publishedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const SHORT_SUMMARY_LENGTH = 180;

export const metadata: Metadata = {
	title: "Season 2 News",
	description: "UNTAR Control news, developer previews, and official Escape from Tarkov announcements.",
	alternates: { canonical: `${seasonPath("season-2")}/news` },
};

/** Stored entries are read through the tagged cache; publishing refreshes it, the hour covers a lost call. */
export const revalidate = 3600;

export default async function Page() {
	const stored = (await readFeedOrEmpty<SeasonNewsBody>(NEWS_FEED_NEWS)).map(
		({ id, date, preview, status, body }): SeasonNewsArticle => ({ id, date, preview, status, ...body }),
	);
	const articles = mergeEntries(SEASON_TWO_NEWS, stored);
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<div className="space-y-4">
				<h1 className="text-2xl font-semibold">Season 2 news</h1>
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
				"grid gap-3 rounded-lg bg-card p-4 text-sm sm:p-6",
				sideBySide && "md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:grid-rows-[auto_1fr] md:gap-x-5",
			)}
		>
			{sideBySide && gallery}
			<div className={cn("min-w-0 space-y-3", sideBySide && "md:col-start-2 md:row-span-2 md:row-start-1")}>
				<header className="space-y-1">
					<div className="flex items-center gap-2">
						<time dateTime={date} className="text-xs text-muted-foreground">
							{publishedDate.format(new Date(date))}
						</time>
						{preview && <Badge tone="warning">Preview</Badge>}
						{article.status && <NewsEntryControls id={id} status={article.status} />}
					</div>
					<h2 id={`${id}-title`} className="text-lg font-semibold leading-snug">
						{title}
					</h2>
				</header>
				{summary && <p className="leading-relaxed text-muted-foreground">{summary}</p>}
				{media?.some((item) => item.kind === "video") && (
					<p className="text-sm text-muted-foreground">Open the video preview on X for playback.</p>
				)}
				{quote && (
					<blockquote cite={sources[0].href} className="space-y-4 leading-relaxed text-muted-foreground">
						{quote.split("\n\n").map((paragraph) => (
							<p key={paragraph}>{paragraph}</p>
						))}
					</blockquote>
				)}
			</div>
			{!sideBySide && gallery}
			<ul aria-label="Sources" className="flex flex-wrap items-start gap-x-3 gap-y-2 self-start text-xs">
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
		</article>
	);
}

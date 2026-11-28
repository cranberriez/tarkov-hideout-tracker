import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { seasonPath } from "@/lib/cfg/seasons";
import { cn } from "@/lib/utils";
import { SeasonPageNav } from "../../components/SeasonPageNav";
import { SEASON_TWO_NEWS, type SeasonNewsArticle } from "./articles";
import { NewsMediaGallery } from "./NewsMediaGallery";

const publishedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export const metadata: Metadata = {
	title: "Season 2 News",
	description: "UNTAR Control news, developer previews, and official Escape from Tarkov announcements.",
	alternates: { canonical: `${seasonPath("season-2")}/news` },
};

export default function Page() {
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<SeasonPageNav current="season-2" />
			<div className="mx-auto max-w-3xl space-y-4">
				<h1 className="text-2xl font-semibold">Season 2 news</h1>
				{SEASON_TWO_NEWS.map((article) => (
					<NewsArticle key={article.id} article={article} />
				))}
			</div>
		</main>
	);
}

function NewsArticle({ article }: { article: SeasonNewsArticle }) {
	const { date, id, media, quote, sources, summary, title } = article;
	const hasMedia = Boolean(media?.length);

	return (
		<article
			id={id}
			aria-labelledby={`${id}-title`}
			className={cn(
				"grid gap-3 rounded-lg bg-card p-4 text-sm sm:p-6",
				hasMedia && "sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:grid-rows-[auto_1fr] sm:gap-x-5",
			)}
		>
			{media && media.length > 0 && <NewsMediaGallery media={media} />}
			<div className={cn("min-w-0 space-y-3", hasMedia && "sm:col-start-2 sm:row-span-2 sm:row-start-1")}>
				<header className="space-y-1">
					<time dateTime={date} className="text-xs text-muted-foreground">
						{publishedDate.format(new Date(date))}
					</time>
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

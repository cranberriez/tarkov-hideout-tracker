import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { seasonPagePreviewMetadata } from "@/features/seasons/share-preview";
import { SEASONS, seasonPath } from "@/lib/cfg/seasons";
import { SeasonChangesProvider } from "../components/SeasonChanges";
import { SeasonLaunchDate } from "../components/SeasonLaunchDate";
import { MostPicked, SeasonModifiers } from "../components/SeasonModifiers";
import { SeasonTwoTeaser } from "./components/SeasonTwoTeaser";

const title = "Season 2 UNTAR Control Modifiers";
const description =
	"Every Escape from Tarkov Season 2 UNTAR Control modifier, with a build planner for personal modifiers.";

export const metadata: Metadata = {
	title,
	description,
	alternates: { canonical: seasonPath("season-2") },
	...seasonPagePreviewMetadata("season-2", title, description),
};

export default function Page() {
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<div>
				<SeasonTwoTeaser />
				<section
					aria-labelledby="season-release-heading"
					className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-untar-surface px-4 py-4 text-untar-ink sm:px-5"
				>
					<div>
						<p className="text-sm font-medium text-untar-ink/75">Release date</p>
						<h2 id="season-release-heading" className="text-2xl font-bold sm:text-3xl">
							<SeasonLaunchDate season={SEASONS[1]} showExactStartNote={false} />
						</h2>
					</div>
					<a
						href="https://x.com/nikgeneburn/status/2133523998432735443"
						className="text-sm underline underline-offset-4"
					>
						Announcement
					</a>
				</section>
				<Link
					href={`${seasonPath("season-2")}/news`}
					className="group flex items-center justify-between gap-4 rounded-b-lg bg-card px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
				>
					<div className="space-y-1">
						<h2 className="text-sm font-semibold">Season 2 news</h2>
						<p className="text-sm text-muted-foreground">Read the latest on UNTAR Control and its Battle Pass.</p>
					</div>
					<span aria-hidden className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground">
						Read <ArrowRight className="size-3.5" />
					</span>
				</Link>
			</div>
			<SeasonChangesProvider>
				<SeasonModifiers seasonId="season-2" />
			</SeasonChangesProvider>
			<MostPicked seasonId="season-1" title="Most picked in Season 1" />
		</main>
	);
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { seasonPagePreviewMetadata } from "@/features/seasons/share-preview";
import { seasonPath } from "@/lib/cfg/seasons";
import { SeasonChangesProvider } from "../components/SeasonChanges";
import { MostPicked, SeasonModifiers } from "../components/SeasonModifiers";
import { SeasonPageNav } from "../components/SeasonPageNav";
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
			<SeasonPageNav current="season-2" />
			<div>
				<SeasonTwoTeaser />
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

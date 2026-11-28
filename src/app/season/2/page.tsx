import type { Metadata } from "next";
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
			<SeasonChangesProvider>
				<SeasonTwoTeaser />
				<SeasonModifiers seasonId="season-2" />
			</SeasonChangesProvider>
			<MostPicked seasonId="season-1" title="Most picked in Season 1" />
		</main>
	);
}

import type { Metadata } from "next";
import { seasonPagePreviewMetadata } from "@/features/seasons/share-preview";
import { seasonPath } from "@/lib/cfg/seasons";
import { MostPicked, SeasonModifiers } from "../components/SeasonModifiers";
import { SeasonPageNav } from "../components/SeasonPageNav";
import { SeasonOneHero } from "./components/SeasonOneHero";

const title = "Season 1 KORD Breach";
const description =
	"Escape from Tarkov Season 1, KORD Breach: every global, positive and negative modifier and the most picked ones.";

export const metadata: Metadata = {
	title,
	description,
	alternates: { canonical: seasonPath("season-1") },
	...seasonPagePreviewMetadata("season-1", title, description),
};

export default function Page() {
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<SeasonPageNav current="season-1" />
			<SeasonOneHero />
			<MostPicked seasonId="season-1" title="Most picked" />
			<SeasonModifiers seasonId="season-1" />
		</main>
	);
}

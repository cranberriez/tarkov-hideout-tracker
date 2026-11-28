import type { Metadata } from "next";
import { SEASONS_PATH } from "@/lib/cfg/seasons";
import { SeasonList } from "./components/SeasonList";

export const metadata: Metadata = {
	title: "Seasons",
	description: "Browse Escape from Tarkov seasons and their dates.",
	alternates: { canonical: SEASONS_PATH },
};

export default function Page() {
	return (
		<main className="container mx-auto space-y-4 px-4 py-6 sm:px-6">
			<h1 className="text-2xl font-semibold">Seasons</h1>
			<SeasonList />
		</main>
	);
}

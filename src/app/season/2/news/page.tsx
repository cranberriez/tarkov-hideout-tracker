import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { seasonPath } from "@/lib/cfg/seasons";
import { SeasonPageNav } from "../../components/SeasonPageNav";

const announcementUrl = "https://x.com/tarkov/status/2125922582121619704";
const announcement = `Less than two weeks remain until the end of the Kord Breach season, and season two - #UNTARControl - kicks off in late December. Heres how it will happen.

On December 7, once the first season ends, PvP Season game mode will become unavailable. All seasonal character progress will be reset, and everyone will start fresh at the launch of season two - following the classic pattern familiar to veterans of the game.

All seasonal rewards, as well as rewards earned for reaching League ranks or progressing through the Battle Pass, will remain available across both PvP and PvE modes, as well as in future seasons.

All achievements earned on your seasonal character will carry over to PvP and PvE modes, including both unique Kord Breach achievements and regular ones - such as those earned for events or endings.

When the season ends, the Kord Breach Battle Pass will be archived, and its progression will stop. In the future, access to it will be available for purchase in the Expansion Hub.

The UNTAR Control Battle Pass will be free throughout the entire second season.

For players who have multiple Battle Passes available at the same time, a switching mechanic will be added. The type of documentation spawning in raid will depend on which Battle Pass is currently active.

In the coming days, we will start sharing details on the new features and content coming in UNTAR Control!`;

export const metadata: Metadata = {
	title: "Season 2 News",
	description: "Official Escape from Tarkov announcements for Season 2 UNTAR Control.",
	alternates: { canonical: `${seasonPath("season-2")}/news` },
};

export default function Page() {
	return (
		<main className="season-page container mx-auto space-y-8 px-4 py-6 sm:px-6">
			<SeasonPageNav current="season-2" />
			<article className="mx-auto max-w-3xl space-y-4 rounded-lg bg-card p-4 sm:p-6">
				<h1 className="text-2xl font-semibold">Season 2 news</h1>
				<blockquote cite={announcementUrl} className="space-y-4 text-sm leading-relaxed text-muted-foreground">
					{announcement.split("\n\n").map((paragraph) => (
						<p key={paragraph}>{paragraph}</p>
					))}
				</blockquote>
				<a
					href={announcementUrl}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
				>
					Original Escape from Tarkov post on X <ArrowUpRight aria-hidden className="size-3.5" />
				</a>
			</article>
		</main>
	);
}

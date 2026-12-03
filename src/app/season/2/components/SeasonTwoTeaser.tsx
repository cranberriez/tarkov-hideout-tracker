"use client";

import { SEASONS } from "@/lib/cfg/seasons";
import { LocalDateTime } from "@/components/ui/LocalDateTime";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { RemoteImage } from "../../components/RemoteImage";
import { SeasonBannerTitle, SeasonBannerTransition } from "../../components/SeasonBanner";
import { SeasonLaunchDate } from "../../components/SeasonLaunchDate";
import { SeasonTwoGallery } from "./SeasonTwoGallery";
import { seasonTwoAnnouncement } from "../announcement";

const STATEMENT =
	"Uncover the truth behind the UN mission in Tarkov - where diplomatic mandates conceal private agendas, alliances are built on silence, and every intervention comes at a price. Trace the decisions that led to the crisis, and discover who stands to gain from its aftermath. Everything is connected. The official record tells one story. What it leaves out tells another.";

export function SeasonTwoTeaser() {
	const season = SEASONS[1];
	const current = useCurrentSeason();
	const kordEnded = current?.id !== "season-1";

	return (
		<SeasonBannerTransition seasonId="season-2">
			<section
				aria-labelledby="untar-control-heading"
				className="grid overflow-hidden bg-untar-surface text-untar-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
			>
				<div className="flex flex-col gap-3 p-5">
					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-sm bg-untar px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-untar-surface">
							Season 2
						</span>
						<span className="text-sm text-untar-ink/70">
							<SeasonLaunchDate season={season} />
						</span>
					</div>
					<SeasonBannerTitle seasonId="season-2" as="h1" id="untar-control-heading" />
					<p className="text-sm leading-6 text-untar-ink/85">
						KORD Breach {kordEnded ? "ended" : "ends"} <LocalDateTime timestamp={SEASONS[0].endsAt} dateOnly />.
						{current === null && " PvP Season is unavailable between the two seasons."}{" "}
						<a href={seasonTwoAnnouncement.url} className="underline underline-offset-2">
							Official announcement
						</a>
					</p>
					<blockquote className="space-y-1 text-sm leading-6 text-untar-ink/85">
						<p>{STATEMENT}</p>
						<footer className="text-xs text-untar-ink/60">— Nikita Buyanov</footer>
					</blockquote>
					<SeasonTwoGallery />
				</div>
				<RemoteImage
					src={season.bannerUrl}
					alt="UNTAR Control key art"
					loading="eager"
					className="season-banner-art size-full max-h-80 object-cover lg:max-h-none"
				/>
			</section>
		</SeasonBannerTransition>
	);
}

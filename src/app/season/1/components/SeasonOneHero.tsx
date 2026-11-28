"use client";

import { SEASONS } from "@/lib/cfg/seasons";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { RemoteImage } from "../../components/RemoteImage";
import { SeasonBannerTitle, SeasonBannerTransition } from "../../components/SeasonBanner";

const date = (value: number) =>
	new Date(value).toLocaleString("en-US", {
		timeZone: "America/Los_Angeles",
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZoneName: "short",
	});

/** Season 1 page hero: live until KORD's configured end, then ended. */
export function SeasonOneHero() {
	const live = useCurrentSeason().id === "season-1";
	const { bannerUrl, description, endsAt, startsOn } = SEASONS[0];
	return (
		<SeasonBannerTransition seasonId="season-1">
			<section
				aria-labelledby="kord-breach-heading"
				className="grid overflow-hidden bg-kord-surface text-untar-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
			>
				<div className="flex flex-col justify-start gap-3 self-start p-5">
					<div className="flex flex-wrap items-center gap-2">
						<span className="rounded-sm bg-kord px-2 py-0.5 text-xs font-bold uppercase tracking-widest text-kord-surface">
							Season 1
						</span>
						<span className="text-xs text-untar-ink/70">
							Started {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(startsOn))} · {live ? "Ends" : "Ended"} {date(endsAt)}
						</span>
					</div>
					<SeasonBannerTitle seasonId="season-1" as="h1" id="kord-breach-heading" />
					<p className="text-sm leading-6 text-untar-ink/85">
						{description} Explore the global modifiers, plan your personal picks, and see which modifiers players chose
						most often.
					</p>
				</div>
				<RemoteImage
					src={bannerUrl}
					alt="KORD Breach key art"
					loading="eager"
					className="season-banner-art size-full max-h-80 object-cover lg:max-h-none"
				/>
			</section>
		</SeasonBannerTransition>
	);
}

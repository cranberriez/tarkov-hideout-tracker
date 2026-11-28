"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { SEASONS, seasonPath } from "@/lib/cfg/seasons";
import { cn } from "@/lib/utils";
import { RemoteImage } from "./RemoteImage";
import { SeasonBannerTitle, SeasonBannerTransition } from "./SeasonBanner";

const calendarDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const pacificDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "America/Los_Angeles" });

export function SeasonList() {
	const currentSeason = useCurrentSeason();

	return (
		<ul className="space-y-4">
			{[...SEASONS].reverse().map((season) => {
				const active = season.id === currentSeason.id;
				const isKord = season.id === "season-1";
				const startDate = isKord ? new Date(season.startsOn) : new Date(season.estimatedStartsAt);

				return (
					<li key={season.id}>
						<SeasonBannerTransition seasonId={season.id}>
							<Link
								href={seasonPath(season.id)}
								aria-labelledby={`${season.id}-card-title`}
								className={cn(
									"group relative grid overflow-hidden text-untar-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]",
									isKord ? "bg-kord-surface" : "bg-untar-surface",
								)}
							>
								<div className="relative flex flex-col items-start justify-center gap-2 p-4 pb-14 min-[380px]:pb-4 min-[380px]:pr-24 sm:pl-6 sm:pr-28">
									<span
										className={cn(
											"rounded-sm px-2 py-0.5 text-xs font-bold uppercase tracking-widest",
											isKord ? "bg-kord text-kord-surface" : "bg-untar text-untar-surface",
										)}
									>
										{isKord ? "Season 1" : "Season 2"}
									</span>
									<SeasonBannerTitle seasonId={season.id} as="h2" id={`${season.id}-card-title`} />
									<p className="text-sm">{season.description}</p>
									<p className="whitespace-nowrap text-sm text-untar-ink/70">
										<time dateTime={isKord ? season.startsOn : startDate.toISOString()}>
											{(isKord ? calendarDate : pacificDate).format(startDate)}
										</time>
										{" – "}
										{season.endsAt === null ? (
											"TBD"
										) : (
											<time dateTime={new Date(season.endsAt).toISOString()}>{pacificDate.format(season.endsAt)}</time>
										)}
									</p>
									<span
										aria-hidden="true"
										className="absolute bottom-3 right-4 inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground sm:right-6"
									>
										View <ArrowRight className="size-3.5" />
									</span>
								</div>
								<div className="season-banner-art relative aspect-[9/2] min-h-20 w-full overflow-hidden sm:min-h-32">
									<RemoteImage
										src={season.bannerUrl}
										alt=""
										className="absolute inset-0 size-full object-cover transition-transform motion-safe:group-hover:scale-105"
									/>
								</div>
								{active && (
									<span
										className={cn(
											"absolute right-0 top-0 px-3 py-1 text-xs font-bold uppercase tracking-widest",
											isKord ? "bg-kord text-kord-surface" : "bg-untar text-untar-surface",
										)}
									>
										Active
									</span>
								)}
							</Link>
						</SeasonBannerTransition>
					</li>
				);
			})}
		</ul>
	);
}

"use client";

import Link from "next/link";
import { ArrowRight, Map, Newspaper } from "lucide-react";
import { LocalDateTime } from "@/components/ui/LocalDateTime";
import { useCurrentSeason } from "@/features/seasons/useCurrentSeason";
import { SEASONS, seasonPath } from "@/lib/cfg/seasons";
import { cn } from "@/lib/utils";
import { RemoteImage } from "./RemoteImage";
import { SeasonBannerTitle, SeasonBannerTransition } from "./SeasonBanner";

const calendarDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const seasonTwoLinks = [
	{
		label: "Season 2 news",
		href: `${seasonPath("season-2")}/news`,
		icon: Newspaper,
		className: "bg-card hover:bg-surface-raised",
	},
	{
		label: "End of the Line",
		href: "/season/preview/end-of-the-line",
		icon: Map,
		className: "bg-linear-to-r from-[#352c1e] to-[#241f18] text-[#e3d1aa] hover:from-[#493a26]",
	},
];

export function SeasonList() {
	const currentSeason = useCurrentSeason();

	return (
		<ul className="space-y-6">
			{[...SEASONS].reverse().map((season) => {
				const isKord = season.id === "season-1";
				const active = isKord && currentSeason.id === season.id;
				const quickLinks = season.id === "season-2" ? seasonTwoLinks : null;
				const href = seasonPath(season.id);

				return (
					<li key={season.id}>
						<SeasonBannerTransition seasonId={season.id}>
							<Link
								href={href}
								aria-labelledby={`${season.id}-card-title`}
								className={cn(
									"group relative grid overflow-hidden text-untar-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]",
									isKord ? "bg-kord-surface" : "bg-untar-surface",
								)}
							>
								<div
									className={cn(
										"relative flex flex-col items-start justify-center gap-2 p-4 sm:pl-6",
										quickLinks ? "sm:pr-6" : "pb-14 min-[380px]:pb-4 min-[380px]:pr-24 sm:pr-28",
									)}
								>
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
										{isKord ? (
											<time dateTime={season.startsOn}>{calendarDate.format(new Date(season.startsOn))}</time>
										) : (
											<>
												~<LocalDateTime timestamp={season.estimatedStartsAt} dateOnly />
											</>
										)}
										{" – "}
										{season.endsAt === null ? "TBD" : <LocalDateTime timestamp={season.endsAt} dateOnly />}
									</p>
									{!quickLinks && (
										<span
											aria-hidden="true"
											className="absolute bottom-3 right-4 inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground sm:right-6"
										>
											View <ArrowRight className="size-3.5" />
										</span>
									)}
								</div>
								<div className="season-banner-art relative aspect-[9/2] min-h-20 w-full self-stretch overflow-hidden sm:min-h-32">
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
						{quickLinks && (
							<div className="grid gap-2 md:grid-cols-3">
								<Link
									href={href}
									aria-label={`View ${season.title}`}
									className="flex items-center justify-between gap-3 bg-untar-surface px-4 py-4 text-sm font-semibold text-untar transition-colors hover:bg-untar-surface/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-6"
								>
									View <ArrowRight aria-hidden className="size-4 shrink-0" />
								</Link>
								{quickLinks.map(({ label, href: linkHref, icon: Icon, className }) => (
									<Link
										key={linkHref}
										href={linkHref}
										className={cn(
											"flex items-center gap-3 px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-6 md:mt-2",
											className,
										)}
									>
										<Icon aria-hidden className="size-4 shrink-0 opacity-75" />
										{label}
										<ArrowRight aria-hidden className="ml-auto size-4 shrink-0 opacity-75" />
									</Link>
								))}
							</div>
						)}
					</li>
				);
			})}
		</ul>
	);
}

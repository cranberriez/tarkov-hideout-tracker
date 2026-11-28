import { ViewTransition, type ReactNode } from "react";
import { getSeason, type SeasonId } from "@/lib/cfg/seasons";
import { cn } from "@/lib/utils";

export function SeasonBannerTransition({ seasonId, children }: { seasonId: SeasonId; children: ReactNode }) {
	return (
		<ViewTransition name={`${seasonId}-banner`} share="season-banner" default="none">
			{children}
		</ViewTransition>
	);
}

export function SeasonBannerTitle({
	seasonId,
	as: Heading,
	id,
}: {
	seasonId: SeasonId;
	as: "h1" | "h2";
	id: string;
}) {
	const [, , first, ...rest] = getSeason(seasonId).title.split(" ");
	const isKord = seasonId === "season-1";
	return (
		<Heading
			id={id}
			className={cn(
				"text-2xl font-black uppercase leading-none sm:text-3xl",
				isKord ? "tracking-[0.18em]" : "tracking-wide",
			)}
		>
			{first} <span className={isKord ? "text-kord" : "text-untar"}>{rest.join(" ")}</span>
		</Heading>
	);
}

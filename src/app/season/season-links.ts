import { Calendar, CornerRightUp, Ticket } from "lucide-react";
import type { MobileNavSection } from "@/components/core/MobileNavMenu";
import { SEASONS, seasonPath } from "@/lib/cfg/seasons";

export const SEASON_TWO_LINKS = [
	{
		label: "Season 2 Battle Pass",
		href: "/battle-pass?season=season-2",
		icon: Ticket,
		className: "bg-card hover:bg-surface-raised",
	},
];

export const SEASON_MOBILE_SECTIONS: MobileNavSection[] = [
	{ name: "Back to tracker", href: "/hideout", trailingIcon: CornerRightUp },
	...[...SEASONS].reverse().map((season) => ({
		name: season.title,
		href: seasonPath(season.id),
		icon: Calendar,
		children:
			season.id === "season-2"
				? SEASON_TWO_LINKS.map(({ label, href, icon }) => ({ name: label, href, icon }))
				: undefined,
	})),
];

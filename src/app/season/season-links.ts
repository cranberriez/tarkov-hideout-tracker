import { Calendar, CornerRightUp, Map, Newspaper } from "lucide-react";
import type { MobileNavSection } from "@/components/core/MobileNavMenu";
import { SEASONS, seasonPath } from "@/lib/cfg/seasons";

export const SEASON_TWO_LINKS = [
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

import { PROFILE_BASE_COLORS, SEASON_2_COLOR } from "./profile-colors";

export type SeasonId = "season-1" | "season-2";
export const FIRST_SEASON_ID: SeasonId = "season-1";
export const SEASONS_PATH = "/season";

export function seasonPath(id: SeasonId) {
	return `${SEASONS_PATH}/${id.slice("season-".length)}`;
}

// December 7, 2026 at 01:00 America/Los_Angeles (PST, UTC−8).
const KORD_ENDS_AT = Date.UTC(2026, 11, 7, 9);

export const SEASONS = [
	{
		id: "season-1",
		name: "KORD",
		title: "Season 1 KORD Breach",
		description: "Take on the Black Division.",
		color: PROFILE_BASE_COLORS.KORD,
		bannerUrl: "https://pbs.twimg.com/media/HK187nMaEAAnX_0?format=jpg&name=medium",
		startsOn: "2026-08-03",
		endsAt: KORD_ENDS_AT,
		forceEliteCrafting: true,
	},
	{
		id: "season-2",
		name: "UNTAR",
		title: "Season 2 UNTAR Control",
		description: "Investigate Tarkov’s UN mission.",
		color: SEASON_2_COLOR,
		bannerUrl: "https://pbs.twimg.com/media/HW6v7zGacAAosFO?format=jpg&name=large",
		// The usual six-hour maintenance window can run longer.
		estimatedStartsAt: KORD_ENDS_AT + 6 * 3_600_000,
		endsAt: null,
		forceEliteCrafting: false,
	},
] as const;
export function getSeason(id: SeasonId) {
	const season = SEASONS.find((entry) => entry.id === id);
	if (!season) throw new Error("Unknown season.");
	return season;
}
/**
 * Development-only "try the switch now". Set in .env (restart `pnpm run dev` after changing):
 *   NEXT_PUBLIC_SEASON_OVERRIDE="season-2"   // UNTAR Control (Season 2)
 *   NEXT_PUBLIC_SEASON_OVERRIDE="season-1"   // KORD (Season 1)
 * Ignored in production builds. Activating a character while overridden saves it in this browser only.
 */
function seasonOverride(): SeasonId | null {
	if (process.env.NODE_ENV === "production") return null;
	const id = process.env.NEXT_PUBLIC_SEASON_OVERRIDE;
	return SEASONS.some((season) => season.id === id) ? (id as SeasonId) : null;
}
/** Availability follows the previous season's end; this never activates a character. */
export function getCurrentSeason(now = Date.now()) {
	const override = seasonOverride();
	if (override) return getSeason(override);
	return SEASONS.find((season) => season.endsAt === null || now <= season.endsAt) ?? SEASONS[SEASONS.length - 1];
}

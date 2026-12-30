import { GAME_MODE_CONFIG, type TarkovJsonGameMode } from "../game-mode";
import { PROFILE_BASE_COLORS, SEASON_2_COLOR } from "./profile-colors";

export type SeasonId = "season-1" | "season-2";
export const FIRST_SEASON_ID: SeasonId = "season-1";
export const SEASONS_PATH = "/season";
export const END_OF_THE_LINE_PATH = `${SEASONS_PATH}/preview/end-of-the-line`;

export function seasonPath(id: SeasonId) {
	return `${SEASONS_PATH}/${id.slice("season-".length)}`;
}

const KORD_STARTS_AT = Date.UTC(2026, 7, 3);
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
		startsOn: new Date(KORD_STARTS_AT).toISOString().slice(0, 10),
		startsAt: KORD_STARTS_AT,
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
		// Approximate availability cutoff for the tracker, not a confirmed server opening time.
		startsAt: Date.UTC(2026, 11, 26, 14),
		startsOn: "2026-12-26",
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
/** A season needs a scheduled start to become available. */
export function getScheduledSeason<
	T extends { startsAt: number | null; endsAt: number | null } = (typeof SEASONS)[number],
>(now: number, seasons: readonly T[] = SEASONS as unknown as readonly T[]): T | null {
	return (
		seasons.find(({ startsAt, endsAt }) => startsAt !== null && now >= startsAt && (endsAt === null || now < endsAt)) ??
		null
	);
}

/**
 * The season a timestamped seasonal event belongs to. Inside a season's window it is that season.
 * In the gap after a season ends, or when the timestamp is unreadable (judged at `now`), it is the
 * latest season that has started, flagged `inSeason: false` so callers can send it to review.
 */
export function getEventSeason<T extends { startsAt: number | null; endsAt: number | null } = (typeof SEASONS)[number]>(
	at: number,
	now = Date.now(),
	seasons: readonly T[] = SEASONS as unknown as readonly T[],
): { season: T; inSeason: boolean } | null {
	const readable = Number.isFinite(at);
	const scheduled = readable ? getScheduledSeason(at, seasons) : null;
	if (scheduled) return { season: scheduled, inSeason: true };
	const time = readable ? at : now;
	const latest = seasons.findLast(({ startsAt }) => startsAt !== null && startsAt <= time);
	return latest ? { season: latest, inSeason: false } : null;
}

export function getCurrentSeason(now = Date.now()) {
	const override = seasonOverride();
	if (override) return getSeason(override);
	return getScheduledSeason(now);
}

export function usesEuroTraders(mode: TarkovJsonGameMode) {
	return mode === GAME_MODE_CONFIG.KORD.dataMode && getCurrentSeason()?.id === "season-2";
}

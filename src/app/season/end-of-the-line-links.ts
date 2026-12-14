export const END_OF_THE_LINE_PATH = "/season/preview/end-of-the-line";

export const END_OF_THE_LINE_NEWS_IDS: readonly string[] = [
	"end-of-the-line-control-room-teaser",
	"possible-end-of-the-line-layout",
	"end-of-the-line-stairwell",
	"end-of-the-line-container-hall",
];

const archivedUpdateDates = new Map([
	["end-of-the-line-nov-28", "2026-11-28"],
	["end-of-the-line-nov-1", "2026-11-01"],
	["patch-1-4-roadmap", "2026-08-27"],
	["end-of-the-line-tarkovtv", "2026-08-21"],
	["end-of-the-line-wip", "2026-05-08"],
	["end-of-the-line-first-reveal", "2025-12-27"],
]);

export function endOfTheLineUpdateHref(newsId: string): string | undefined {
	if (END_OF_THE_LINE_NEWS_IDS.includes(newsId)) return `${END_OF_THE_LINE_PATH}#${newsId}`;
	const date = archivedUpdateDates.get(newsId);
	return date ? `${END_OF_THE_LINE_PATH}#update-${date}` : undefined;
}

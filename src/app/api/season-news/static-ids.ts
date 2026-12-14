import preview from "@/app/season/preview/end-of-the-line/end-of-the-line-page.json";
import { SEASON_TWO_NEWS } from "@/app/season/2/news/articles";

/** Ids of the hand-written entries per feed; a stored entry with one of these never shows, so create refuses it. */
export function staticEntryIds(feed: string): string[] {
	if (feed === "season-2-news") return SEASON_TWO_NEWS.map((article) => article.id);
	if (feed === "preview:end-of-the-line") return preview.groups.map((group) => group.id);
	return [];
}

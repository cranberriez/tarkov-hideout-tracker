import { END_OF_THE_LINE_PATH } from "@/lib/cfg/seasons";

/** Tag the revalidate route drops after an entry is published or hidden. */
export const SEASON_NEWS_TAG = "season-news";
/** Pages that render the feeds; the revalidate route refreshes them with the tag. */
export const SEASON_NEWS_PATHS = ["/season/2/news", END_OF_THE_LINE_PATH] as const;

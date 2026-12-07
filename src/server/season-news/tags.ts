/** Tag the revalidate route drops after an entry is published or hidden. */
export const SEASON_NEWS_TAG = "season-news";
/** Pages that render the feeds; the revalidate route refreshes them with the tag. */
export const SEASON_NEWS_PATHS = ["/season/2/news", "/season/preview/end-of-the-line"] as const;

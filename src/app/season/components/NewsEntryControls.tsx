import { isNewsAuthoringEnabled } from "@/server/season-news/access";
import type { NewsStatus } from "@/server/season-news/schemas";
import { NewsEntryButtons } from "./NewsEntryButtons";

/** Local-development news controls for a stored entry; renders nothing on a deployed site. */
export function NewsEntryControls({ id, status, endOfTheLine }: { id: string; status: NewsStatus; endOfTheLine?: boolean }) {
	if (!isNewsAuthoringEnabled()) return null;
	return <NewsEntryButtons id={id} status={status} endOfTheLine={endOfTheLine} />;
}

import { isNewsAuthoringEnabled } from "@/server/season-news/access";
import type { NewsStatus } from "@/server/season-news/schemas";
import { NewsEntryButtons } from "./NewsEntryButtons";

/** Local-development Publish/Hide buttons for a stored entry; renders nothing on a deployed site. */
export function NewsEntryControls({ id, status }: { id: string; status: NewsStatus }) {
	if (!isNewsAuthoringEnabled()) return null;
	return <NewsEntryButtons id={id} status={status} />;
}

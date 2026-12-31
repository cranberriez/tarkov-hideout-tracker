import { questViewPath, questsHref, splitModePath } from "../../lib/entity-routes";
import type { GameMode } from "../../lib/game-mode";
import { decodeRouteParam } from "../../lib/utils/route-param";

export { QUEST_VIEW_PARAM, QUEST_VIEWS, questHref, questsHref } from "../../lib/entity-routes";
export type { QuestView } from "../../lib/entity-routes";

/** Legacy `/quests?quest=<id>` links; redirected by the proxy to the saved mode. */
export const LEGACY_QUEST_QUERY_PARAM = "quest";

/** Legacy `#quest-<id>` fragments never reach the server, so the client translates them. */
export function getLegacyQuestHashId(hash: string): string | null {
	const match = hash.match(/^#quest-(.+)$/);
	return match ? decodeURIComponent(match[1]) : null;
}

export const questTabs = ["quests", "maps", "events", "lines", "board"] as const;
export type QuestTab = (typeof questTabs)[number];
export function questTabFromPath(pathname: string) {
	const path = splitModePath(pathname).path.replace(/\/$/, "");
	return questTabs.find((tab) => questViewPath(tab) === path);
}

export function pushQuestUrl(href: string) {
	const url = new URL(href, window.location.href);
	if (url.href === window.location.href) return;
	const from = questTabFromPath(window.location.pathname) ?? window.history.state?.questOrigin;
	window.history.pushState(selectedQuestIdFromPath(url.pathname) ? { questOrigin: from } : null, "", href);
}

/** The quest a workspace URL selects (`/<mode>/quests/<id>`), or null for the index and other pages. */
export function selectedQuestIdFromPath(pathname: string): string | null {
	if (questTabFromPath(pathname)) return null;
	const match = splitModePath(pathname).path.match(/^\/quests\/([^/]+)\/?$/);
	return match ? decodeRouteParam(match[1]) : null;
}

/** Whether a same-origin URL is a quest workspace page (index or quest) in `mode`. */
export function isQuestWorkspaceUrl(url: URL, mode: GameMode): boolean {
	const { mode: urlMode, path } = splitModePath(url.pathname);
	return urlMode === mode && /^\/quests(?:\/[^/]+)?\/?$/.test(path);
}

/** Missing-quest pages can render before the workspace provider has loaded. */
export function questNotFoundIndexHref(mode: GameMode, workspaceIndexHref?: string): string {
	return workspaceIndexHref ?? questsHref(mode);
}

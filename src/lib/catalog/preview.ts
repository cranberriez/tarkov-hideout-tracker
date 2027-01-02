import type { QueryClient } from "@tanstack/react-query";
import type { TarkovJsonGameMode } from "../game-mode";
import { isDev } from "../is-dev";
// Pin a source for one page lifetime. A hard navigation resets the query cache.
export const localPreview =
	isDev && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("catalog") === "local";

export async function previewCatalog(client: QueryClient, mode: TarkovJsonGameMode) {
	const { loadCatalog } = await import("./local");
	return loadCatalog(client, mode);
}

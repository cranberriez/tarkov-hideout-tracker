import type { QueryClient } from "@tanstack/react-query";
import type { TarkovJsonGameMode } from "../game-mode";
import { isDev } from "../is-dev";
// Server rendering and browser queries must agree before either starts reading.
export const localPreview =
	process.env.CATALOG_R2_PREVIEW === "true" || (isDev && process.env.NEXT_PUBLIC_CATALOG_SOURCE !== "api");

export const catalogOrigin = localPreview
	? process.env.NEXT_PUBLIC_CATALOG_ORIGIN?.trim().replace(/\/+$/, "")
	: undefined;

export function catalogUrl(mode: TarkovJsonGameMode) {
	return "/api/dev/catalog?mode=" + mode;
}

export async function previewCatalog(client: QueryClient, mode: TarkovJsonGameMode) {
	const { loadCatalog } = await import("./local");
	return loadCatalog(client, mode);
}

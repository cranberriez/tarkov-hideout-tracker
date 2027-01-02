import { catalogOrigin, localPreview } from "@/lib/catalog/preview";
import { validateSnapshot } from "@/lib/catalog/validate";
import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { DEFAULT_TARKOV_JSON_GAME_MODE } from "@/lib/game-mode";
import { isIndexableHost, SITE_URL } from "@/lib/seo";
import { withPageRepository } from "@/server/queries/currentPageRepository";
import { getSitemapPaths, sitemapPaths } from "@/server/queries/getSitemapPaths";

async function loadPaths() {
	const mode = DEFAULT_TARKOV_JSON_GAME_MODE;
	if (process.env.NODE_ENV === "development" && localPreview) {
		if (catalogOrigin) {
			const { readRemote } = await import("@/lib/catalog/remote");
			return sitemapPaths(validateSnapshot(await readRemote(catalogOrigin, mode), mode));
		}
		const { readPreview } = await import("../../catalog-generator/src/read-preview");
		return sitemapPaths(validateSnapshot(JSON.parse(await readPreview(mode)), mode));
	}
	return withPageRepository(mode, getSitemapPaths);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	if (!isIndexableHost((await headers()).get("host"))) return [];
	const paths = await loadPaths();
	return paths.map((path) => ({ url: new URL(path, SITE_URL).href }));
}

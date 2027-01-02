import { getRecipeGraphItemIds } from "./query-utils";
import { buildChecklistReferences } from "./checklist-references";
import type { TarkovDataRepository } from "@/server/repositories/tarkov-data/types";
import {
	canonicalPriceIds,
	isPriceItemId,
	type PriceRequest,
	type PriceResponse,
} from "../../lib/query/price-contract";

export async function getItemPriceResponse(
	request: PriceRequest,
	repository?: TarkovDataRepository,
): Promise<PriceResponse> {
	const { mode } = request;
	if (!repository) {
		const { withPageRepository } = await import("./currentPageRepository");
		return withPageRepository(mode, (repo) => getItemPriceResponse(request, repo));
	}
	let ids = request.ids;
	if (request.scope === "checklist") {
		// A failed domain must not publish a partial scope into the CDN cache.
		const [stations, quests] = await Promise.all([
			repository.hideout.getStations(mode),
			repository.quests.getAll(mode),
		]);
		ids = buildChecklistReferences(mode, stations.data, quests.data).itemIds;
	} else if (request.scope === "recipes") {
		const [barters, crafts] = await Promise.all([
			repository.recipes.getBarters(mode),
			repository.recipes.getCrafts(mode),
		]);
		ids = getRecipeGraphItemIds(barters.data, crafts.data);
	}
	const itemIds = canonicalPriceIds(ids ?? []).filter(isPriceItemId);
	const result = await repository.prices.getCurrent(mode, itemIds);
	return { itemIds, prices: result.data };
}

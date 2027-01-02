import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createJiti } from "jiti";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "../../../lib/query/client";

const jiti = createJiti(import.meta.url, {
	alias: { "@": path.join(process.cwd(), "src") },
	jsx: { runtime: "automatic" },
	fsCache: false,
});
const { ItemDetailUsageTabs } = await jiti.import<typeof import("./ItemDetailUsageTabs")>("./ItemDetailUsageTabs.tsx");

test("usage tab content scrolls independently below a fixed tab bar", () => {
	const client = createQueryClient();
	const markup = renderToStaticMarkup(
		createElement(
			QueryClientProvider,
			{ client },
			createElement(ItemDetailUsageTabs, {
				selectedItemId: "item-a",
				stationRequirements: [],
				stationLevels: {},
				hiddenStations: {},
				questItemState: null,
				questRewards: [],
				questUnlocks: () => [],
				anyOfGroups: [],
				itemDetailsById: {},
				traderOffers: [],
				crafts: [],
				usedInBarters: [],
				usedInCrafts: [],
				relationsLoading: false,
				relationErrors: { hideout: "Station data missing", quests: "Quest data missing" },
				onRetryRelations: () => {},
				acquisitionLoading: false,
				presentation: {
					layout: "full",
					uses: ["hideout", "quests"],
					counts: { hideout: 0, quests: 0, traders: 0, crafting: 0 },
					activeTab: "hideout",
				},
				barterError: null,
				craftError: null,
				onRetryAcquisition: () => {},
				acquisitionWarning: null,
				profileReady: true,
				completedQuests: {},
				traderLoyaltyLevels: {},
				gameEdition: null,
				gameMode: "regular",
				showPriceHistory: false,
				barterEvaluationsById: {},
				craftEvaluationsById: {},
				profitLoading: false,
				profitError: null,
				onRetryProfit: () => {},
			}),
		),
	);

	assert.match(markup, /class="[^"]*shrink-0[^"]*" role="tablist"/);
	assert.match(markup, /role="tabpanel"[^>]*class="[^"]*min-h-0[^"]*overflow-y-auto/);
	assert.match(markup, /Station data missing/);
	assert.match(markup, /Try again/);
	assert.doesNotMatch(markup, /Traders|Crafting|History|Analytics/);
});

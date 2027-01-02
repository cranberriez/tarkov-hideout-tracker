"use client";

import { memo } from "react";
import type { NeedBreakdown } from "@/lib/utils/item-needs";
import { useInventoryEdit } from "./InventoryEditSession";
import type { CurrentPrice } from "@/types/prices";
import { ItemDetailInventory } from "./ItemDetailInventory";
import { ItemDetailMarket } from "./ItemDetailMarket";

interface ItemDetailSidebarProps {
	inHeader?: boolean;
	marketRow?: boolean;
	itemId: string;
	priceLoadState?: "pending" | "error" | "ready";
	owned: { have: number; haveFir: number };
	marketPrice: CurrentPrice | null | undefined;
	relativeUpdatedAt: string | null;
	isFiat: boolean;
	showMarket: boolean;
	minLevelForFlea?: number | null;
	playerLevel: number;
	needs: NeedBreakdown | null;
	profileReady: boolean;
}

export const ItemDetailSidebar = memo(function ItemDetailSidebar({
	inHeader,
	marketRow,
	itemId,
	priceLoadState,
	owned,
	marketPrice,
	relativeUpdatedAt,
	isFiat,
	showMarket,
	minLevelForFlea,
	playerLevel,
	needs,
	profileReady,
}: ItemDetailSidebarProps) {
	const { save, reset } = useInventoryEdit(itemId, owned);

	return (
		<aside
			className={
				marketRow
					? "grid min-w-0 gap-5 px-4 pb-4 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-8 lg:px-6 lg:pb-5 lg:[&>section]:min-w-0"
					: inHeader
						? "grid min-w-0 gap-5 px-4 pb-4 lg:min-h-0 lg:max-h-full lg:self-center lg:overflow-y-auto lg:py-4 lg:pl-0 lg:pr-16"
						: "min-w-0 space-y-7 p-5 lg:min-h-0 lg:overflow-y-auto lg:p-6"
			}
		>
			<ItemDetailInventory owned={owned} needs={needs} onSave={save} onReset={reset} disabled={!profileReady} />
			{priceLoadState && priceLoadState !== "ready" && (
				<p role="status" className="px-4 py-3 text-xs text-muted-foreground">
					{priceLoadState === "pending"
						? "Loading item price…"
						: "Price could not be loaded. Reload the page to try again."}
				</p>
			)}
			{showMarket && marketPrice && (
				<ItemDetailMarket
					separateTraders={marketRow}
					marketPrice={marketPrice}
					relativeUpdatedAt={relativeUpdatedAt}
					valuationCount={owned.have + owned.haveFir}
					isFiat={isFiat}
					minLevelForFlea={minLevelForFlea}
					playerLevel={playerLevel}
				/>
			)}
		</aside>
	);
});

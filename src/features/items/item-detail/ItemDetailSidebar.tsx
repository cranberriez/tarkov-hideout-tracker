"use client";

import { memo } from "react";
import type { NeedBreakdown } from "@/lib/utils/item-needs";
import { useInventoryEdit } from "./InventoryEditSession";
import type { CurrentPrice } from "@/types/prices";
import { ItemDetailInventory } from "./ItemDetailInventory";
import { ItemDetailMarket } from "./ItemDetailMarket";

interface ItemDetailSidebarProps {
	compact?: boolean;
	inHeader?: boolean;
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
	compact,
	inHeader,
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
				inHeader
					? `grid min-w-0 gap-5 px-4 pb-4 lg:min-h-0 lg:max-h-full lg:self-center lg:overflow-y-auto lg:py-4 lg:pl-0 lg:pr-16 ${showMarket ? "sm:grid-cols-2" : ""}`
					: `min-w-0 p-5 lg:min-h-0 lg:overflow-y-auto lg:p-6 ${compact && showMarket ? "grid gap-7 sm:grid-cols-2" : "space-y-7"}`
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

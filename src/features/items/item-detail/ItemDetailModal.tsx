"use client";

import { DialogTitle } from "@/components/ui/dialog";
import { Bug, X } from "lucide-react";
import type { ItemSummary } from "@/types/items";
import styles from "./ItemDetailHeader.module.css";
import { ItemDetailHeader } from "./ItemDetailHeader";
import { ItemDetailSidebar } from "./ItemDetailSidebar";
import { ItemDetailUsageTabs } from "./ItemDetailUsageTabs";
import { useItemDetailModalController } from "./useItemDetailsController";
import { ItemDetailLoading, ITEM_DETAIL_LOADING_CLASS } from "./ItemDetailLoading";
import { BACK_PANEL_HEIGHT_CLASS, ItemDetailBackButton, PANEL_HEIGHT_CLASS } from "./ItemDetailBackButton";
import type { ItemDetailEntry } from "./item-detail-navigation";
import { itemImageUrl } from "@/lib/utils/item-images";

export interface ItemDetailModalProps {
	item: ItemSummary | null;
	isOpen: boolean;
	previousEntry: ItemDetailEntry | null;
	onBack: () => void;
	onClose: () => void;
}

export function ItemDetailModalContent(props: ItemDetailModalProps) {
	const vm = useItemDetailModalController(props);
	const { selectedItem } = vm;
	if (!selectedItem) return null;
	// Show details after the initial detail domains settle. Errors must remain visible;
	// acquisition/profit requests retain their own loading states in the full UI.
	const loading = vm.initialDetailLoading;
	const { layout } = vm.presentation;
	const compact = layout === "compact";
	const inventoryInHeader = !compact && vm.showSidebar;
	const columns = !inventoryInHeader
		? ""
		: vm.showMarket
			? "lg:[--sidebar-width:36rem] xl:[--sidebar-width:40rem]"
			: "lg:[--sidebar-width:22rem]";
	const rows = layout === "full" ? "lg:min-h-0 lg:flex-1 lg:grid-rows-[fit-content(45%)_minmax(0,1fr)]" : "";
	const width = compact
		? vm.showMarket
			? "lg:max-w-3xl"
			: "lg:max-w-md"
		: layout === "single"
			? "lg:max-w-5xl"
			: "lg:max-w-full";

	return (
		<div
			aria-busy={loading}
			className={loading ? ITEM_DETAIL_LOADING_CLASS : `pointer-events-auto relative mx-auto w-full ${width}`}
		>
			<DialogTitle className="sr-only">{selectedItem.name}</DialogTitle>
			{loading ? (
				<ItemDetailLoading item={selectedItem} onClose={vm.close} />
			) : (
				<>
					{vm.previousEntry && <ItemDetailBackButton previousEntry={vm.previousEntry} onBack={vm.back} />}
					<div
						className={`flex w-full flex-col bg-card ${layout === "full" || vm.showDebug ? "lg:h-[min(86dvh,43rem)] lg:overflow-hidden" : "lg:overflow-y-auto"} lg:min-h-0 lg:rounded-2xl lg:shadow-2xl ${vm.previousEntry ? BACK_PANEL_HEIGHT_CLASS : PANEL_HEIGHT_CLASS}`}
					>
						{vm.showDebug && vm.isDevelopment ? (
							<section className="flex min-h-0 flex-1 min-w-0 flex-col overflow-hidden bg-[var(--background)]">
								<header className="flex items-center justify-between border-b border-border-color px-4 py-3">
									<div>
										<p className="text-xs font-semibold text-foreground">Item debug data</p>
										<p className="mt-0.5 text-[10px] text-muted-foreground">Item and related modal data</p>
									</div>
									<button
										type="button"
										onClick={vm.close}
										className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-highlight/5 hover:text-foreground"
										aria-label="Close item details"
									>
										<X size={18} />
									</button>
								</header>
								<pre className="min-h-0 flex-1 overflow-auto p-4 text-[10px] leading-relaxed text-muted-foreground">
									{JSON.stringify(vm.debugData, null, 2)}
								</pre>
							</section>
						) : (
							<div className={`relative grid min-w-0 grid-cols-1 ${rows}`}>
								<div className={inventoryInHeader ? `${styles.summary} ${columns}` : undefined}>
									<header
										className={
											inventoryInHeader
												? "lg:min-h-0 lg:overflow-y-auto lg:self-center lg:max-h-full"
												: "lg:col-span-full"
										}
									>
										<ItemDetailHeader
											compact
											inlineInventory={inventoryInHeader}
											item={selectedItem}
											demand={vm.demandSummary}
										/>
										<button
											type="button"
											onClick={vm.close}
											className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-highlight/5 text-muted-foreground transition-colors hover:bg-highlight/10 hover:text-foreground sm:right-4 sm:top-4"
											aria-label="Close item details"
										>
											<X size={18} />
										</button>
									</header>

									{vm.showSidebar && (
										<ItemDetailSidebar
											inHeader={inventoryInHeader}
											compact={compact}
											key={vm.selectedItemId}
											itemId={vm.selectedItemId}
											owned={vm.owned}
											marketPrice={vm.marketPrice}
											priceLoadState={selectedItem.priceLoadState}
											relativeUpdatedAt={vm.relativeUpdatedAt}
											isFiat={vm.isFiat}
											showMarket={vm.showMarket}
											minLevelForFlea={selectedItem.minLevelForFlea}
											playerLevel={vm.playerLevel}
											needs={vm.needsBreakdown}
											profileReady={vm.profileReady}
										/>
									)}
								</div>
								<ItemDetailUsageTabs
									className="lg:col-span-full"
									presentation={vm.presentation}
									onTabChange={vm.setActiveTab}
									key={`usage-${vm.tarkovMode}-${vm.selectedItemId}`}

									selectedItemId={selectedItem.id}
									selectedItemImageLink={itemImageUrl(selectedItem)}
									stationRequirements={vm.stationRequirements}
									stationLevels={vm.stationLevels}
									hiddenStations={vm.hiddenStations}
									questItemState={vm.questItemState}
									questRewards={vm.questRewards}
									anyOfGroups={vm.questAnyOfGroupState}
									itemDetailsById={vm.itemDetailsById}
									traderOffers={vm.traderOffers}
									crafts={vm.crafts}
									usedInBarters={vm.usedInBarters}
									usedInCrafts={vm.usedInCrafts}
									relationsLoading={vm.relationsLoading}
									relationErrors={vm.relationErrors}
									onRetryRelations={vm.retryRelations}
									acquisitionLoading={vm.usageLoading}
									barterError={vm.barterError}
									craftError={vm.craftError}
									onRetryAcquisition={vm.retryUsage}
									acquisitionWarning={vm.usagePresentationError}
									profileReady={vm.profileReady}
									completedQuests={vm.completedQuests}
									traderLoyaltyLevels={vm.traderLoyaltyLevels}
									gameEdition={vm.gameEdition}
									gameMode={vm.tarkovMode}
									showPriceHistory={vm.showPriceHistory}
									barterEvaluationsById={vm.barterEvaluationsById}
									craftEvaluationsById={vm.craftEvaluationsById}
									overrides={vm.overrides}
									profitLoading={vm.profitLoading}
									profitError={vm.profitError}
									onRetryProfit={vm.retryProfit}
								/>
							</div>
						)}
					</div>
					{vm.isDevelopment && (
						<button
							type="button"
							onClick={vm.toggleDebug}
							aria-label={vm.showDebug ? "Hide item debug data" : "Show item debug data"}
							aria-expanded={vm.showDebug}
							className={`absolute bottom-2 right-2 z-[60] flex h-6 w-6 items-center justify-center rounded-full border bg-[var(--card-bg)] shadow-xl transition-colors lg:-bottom-2.5 lg:-right-2.5 ${vm.showDebug ? "border-brand/50 text-brand" : "border-highlight/15 text-subtle-foreground hover:border-highlight/30 hover:text-foreground"}`}
						>
							<Bug size={11} />
						</button>
					)}
				</>
			)}
		</div>
	);
}

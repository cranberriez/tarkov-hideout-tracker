"use client";

import { useState, type ReactNode } from "react";
import { Activity, ChartNoAxesCombined, ClipboardList, Hammer, ShoppingCart, Wrench } from "lucide-react";
import type { DerivedQuestAnyOfGroup, DerivedQuestItemState, QuestRewardLink } from "@/lib/quests/quest-item-index";
import { ItemDetailHideoutRequirements, type StationRequirementEntry } from "./ItemDetailHideoutRequirements";
import { ItemDetailQuestRequirements, type ItemDetailQuestRequirementsProps } from "./ItemDetailQuestRequirements";
import { ItemDetailSection } from "./ItemDetailSection";
import { ItemDetailAcquisition } from "./ItemDetailAcquisition";
import { ItemDetailCrafting } from "./ItemDetailCrafting";
import { ItemDetailPriceHistory } from "./ItemDetailPriceHistory";
import { ItemDetailMarketAnalytics } from "./ItemDetailMarketAnalytics";
import { getCachedPriceHistoryAvailability } from "./price-history-query";
import type { ItemCraftRecipe, ItemTraderOffer } from "@/features/items/item-detail/item-detail-types";
import type { ItemSummary } from "@/types/items";
import type { GameEdition } from "@/lib/stores/useUserStore";
import type { itemDetailLayout, UsageTab } from "./item-detail-layout";
import type { TarkovJsonGameMode } from "@/lib/game-mode";
import type { ManualPriceOverrides, RecipeEvaluation } from "@/lib/price-calculation";
import { useQueryClient } from "@tanstack/react-query";

const tabInfo = {
	hideout: ["Hideout", Hammer],
	quests: ["Quests", ClipboardList],
	traders: ["Traders", ShoppingCart],
	crafting: ["Crafting", Wrench],
	prices: ["History", ChartNoAxesCombined],
	analytics: ["Analytics", Activity],
} as const;

interface ItemDetailUsageTabsProps {
	presentation: ReturnType<typeof itemDetailLayout>;
	onTabChange?: (tab: UsageTab | null) => void;
	className?: string;
	/** Desktop dialogs cap and scroll the panel; smaller dialogs and pages let it flow. */
	contained?: boolean;
	selectedItemId: string;
	selectedItemImageLink?: string;
	stationRequirements: [string, StationRequirementEntry[]][];
	stationLevels: Record<string, number>;
	hiddenStations: Record<string, boolean>;
	questItemState: DerivedQuestItemState | null;
	questRewards: QuestRewardLink[];
	questUnlocks: ItemDetailQuestRequirementsProps["questUnlocks"];
	anyOfGroups: DerivedQuestAnyOfGroup[];
	itemDetailsById: Record<string, ItemSummary>;
	traderOffers: ItemTraderOffer[];
	crafts: ItemCraftRecipe[];
	/** Recipes that consume the item, listed below the ones that produce it. */
	usedInBarters: ItemTraderOffer[];
	usedInCrafts: ItemCraftRecipe[];
	relationsLoading: boolean;
	relationErrors: { hideout: string | null; quests: string | null };
	onRetryRelations: () => void;
	acquisitionLoading: boolean;
	barterError: string | null;
	craftError: string | null;
	onRetryAcquisition: () => void;
	acquisitionWarning: string | null;
	/** False until the saved profile loads (and on the server): status indicators stay neutral. */
	profileReady: boolean;
	completedQuests: Record<string, boolean>;
	traderLoyaltyLevels: Record<string, number>;
	gameEdition: GameEdition | null;
	gameMode: TarkovJsonGameMode;
	showPriceHistory: boolean;
	barterEvaluationsById: Readonly<Record<string, RecipeEvaluation>>;
	craftEvaluationsById: Readonly<Record<string, RecipeEvaluation>>;
	overrides?: ManualPriceOverrides;
	profitLoading: boolean;
	profitError: string | null;
	onRetryProfit: () => void;
}

export function ItemDetailUsageTabs({
	presentation,
	onTabChange = () => {},
	className = "",
	contained = true,
	selectedItemId,
	selectedItemImageLink,
	stationRequirements,
	stationLevels,
	hiddenStations,
	questItemState,
	questRewards,
	questUnlocks,
	anyOfGroups,
	itemDetailsById,
	traderOffers,
	crafts,
	usedInBarters,
	usedInCrafts,
	relationsLoading,
	relationErrors,
	onRetryRelations,
	acquisitionLoading,
	barterError,
	craftError,
	onRetryAcquisition,
	acquisitionWarning,
	profileReady,
	completedQuests,
	traderLoyaltyLevels,
	gameEdition,
	gameMode,
	showPriceHistory,
	barterEvaluationsById,
	craftEvaluationsById,
	overrides = {},
	profitLoading,
	profitError,
	onRetryProfit,
}: ItemDetailUsageTabsProps) {
	const queryClient = useQueryClient();
	const { uses, counts, activeTab } = presentation;
	const { hideout: hideoutCount, quests: questCount, traders: traderCount, crafting: craftCount } = counts;
	const [hasLoadedPriceHistory, setHasLoadedPriceHistory] = useState<boolean | null>(() =>
		getCachedPriceHistoryAvailability(queryClient, selectedItemId, gameMode),
	);
	const tabs: UsageTab[] = [...uses];
	if (showPriceHistory && hasLoadedPriceHistory !== false) tabs.push("prices");
	if (showPriceHistory) tabs.push("analytics");
	const selectedTab = activeTab === "prices" && hasLoadedPriceHistory === false ? (tabs[0] ?? null) : activeTab;
	const chartOnly = uses.length === 0;
	const selectedItem = itemDetailsById[selectedItemId] ?? {
		id: selectedItemId,
		name: "Selected item",
		normalizedName: selectedItemId,
		iconLink: selectedItemImageLink,
	};

	if (relationsLoading || acquisitionLoading)
		return (
			<p role="status" className="p-5 text-sm text-muted-foreground">
				Loading item uses…
			</p>
		);
	if (!tabs.length) return null;

	return (
		<section className={`flex min-h-0 min-w-0 flex-col px-3 pb-3 lg:px-4 lg:pb-4 ${className}`}>
			{(tabs.length > 1 || chartOnly) && (
				<div
					className="mb-2.5 flex shrink-0 flex-wrap items-center gap-1.5"
					role={chartOnly ? "group" : "tablist"}
					aria-label="Item details"
				>
					{tabs.map((tab) => {
						const [label, Icon] = tabInfo[tab];
						const active = selectedTab === tab;
						const count = tab === "prices" || tab === "analytics" ? null : counts[tab];
						return (
							<button
								key={tab}
								type="button"
								role={chartOnly ? undefined : "tab"}
								aria-selected={chartOnly ? undefined : active}
								aria-pressed={chartOnly ? active : undefined}
								onClick={() => onTabChange(chartOnly && active ? null : tab)}
								className={`flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors ${active ? "bg-brand/15 text-brand" : "bg-highlight/[0.04] text-muted-foreground hover:bg-highlight/[0.08] hover:text-foreground"}`}
							>
								<Icon size={14} />
								{label}
								{count != null && count > 0 && <span className="font-mono text-xs opacity-80">{count}</span>}
							</button>
						);
					})}
				</div>
			)}
			{selectedTab && (
				<div
					key={selectedTab}
					role={chartOnly || tabs.length === 1 ? "region" : "tabpanel"}
					aria-label={tabInfo[selectedTab][0]}
					className={
						contained ? "flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1" : "flex flex-1 flex-col"
					}
				>
					<UsagePanel active={selectedTab === "hideout"}>
						<>
							{!relationsLoading && !relationErrors.hideout && hideoutCount === 0 && (
								<p className="px-4 py-6 text-sm text-muted-foreground">No hideout requirements.</p>
							)}
							{(relationsLoading || relationErrors.hideout) && (
								<RelationState
									loading={relationsLoading}
									error={relationErrors.hideout}
									loadingMessage="Loading hideout data…"
									onRetry={onRetryRelations}
								/>
							)}
							{hideoutCount > 0 && (
								<ItemDetailHideoutRequirements
									selectedItemImageLink={selectedItemImageLink}
									stationRequirements={stationRequirements}
									profileReady={profileReady}
									stationLevels={stationLevels}
									hiddenStations={hiddenStations}
								/>
							)}
						</>
					</UsagePanel>
					<UsagePanel active={selectedTab === "quests"}>
						<>
							{!relationsLoading && !relationErrors.quests && questCount === 0 && (
								<p className="px-4 py-6 text-sm text-muted-foreground">No matching quest requirements or rewards.</p>
							)}
							{(relationsLoading || relationErrors.quests) && (
								<RelationState
									loading={relationsLoading}
									error={relationErrors.quests}
									loadingMessage="Loading quest data…"
									onRetry={onRetryRelations}
								/>
							)}
							{questCount > 0 && (
								<ItemDetailQuestRequirements
									selectedItemId={selectedItemId}
									selectedItemImageLink={selectedItemImageLink}
									questItemState={questItemState}
									questRewards={questRewards}
									questUnlocks={questUnlocks}
									anyOfGroups={anyOfGroups}
									itemDetailsById={itemDetailsById}
									completedQuests={completedQuests}
								/>
							)}
						</>
					</UsagePanel>
					<UsagePanel active={selectedTab === "traders"}>
						<AcquisitionState
							loading={acquisitionLoading}
							error={barterError}
							warning={acquisitionWarning}
							empty={traderCount === 0}
							onRetry={onRetryAcquisition}
						>
							{traderOffers.length > 0 && (
								<ItemDetailSection title="Trader offers">
									<ItemDetailAcquisition
										offers={traderOffers}
										profileReady={profileReady}
										completedQuests={completedQuests}
										traderLoyaltyLevels={traderLoyaltyLevels}
										overrides={overrides}
										evaluationsById={barterEvaluationsById}
										profitLoading={profitLoading}
										profitError={profitError}
										onRetryProfit={onRetryProfit}
										outputItem={selectedItem}
									/>
								</ItemDetailSection>
							)}
							{usedInBarters.length > 0 && (
								<ItemDetailSection title="Used in barters">
									<ItemDetailAcquisition
										offers={usedInBarters}
										profileReady={profileReady}
										completedQuests={completedQuests}
										traderLoyaltyLevels={traderLoyaltyLevels}
										evaluationsById={NO_EVALUATIONS}
										profitLoading={false}
										profitError={null}
										outputItem={selectedItem}
										usedIn
									/>
								</ItemDetailSection>
							)}
						</AcquisitionState>
					</UsagePanel>
					<UsagePanel active={selectedTab === "crafting"}>
						<AcquisitionState
							loading={acquisitionLoading}
							error={craftError}
							warning={acquisitionWarning}
							empty={craftCount === 0}
							onRetry={onRetryAcquisition}
						>
							{crafts.length > 0 && (
								<ItemDetailSection title="Crafts">
									<ItemDetailCrafting
										recipes={crafts}
										profileReady={profileReady}
										completedQuests={completedQuests}
										stationLevels={stationLevels}
										gameEdition={gameEdition}
										overrides={overrides}
										evaluationsById={craftEvaluationsById}
										profitLoading={profitLoading}
										profitError={profitError}
										onRetryProfit={onRetryProfit}
										outputItem={selectedItem}
									/>
								</ItemDetailSection>
							)}
							{usedInCrafts.length > 0 && (
								<ItemDetailSection title="Used in crafts">
									<ItemDetailCrafting
										recipes={usedInCrafts}
										profileReady={profileReady}
										completedQuests={completedQuests}
										stationLevels={stationLevels}
										gameEdition={gameEdition}
										evaluationsById={NO_EVALUATIONS}
										profitLoading={false}
										profitError={null}
										outputItem={selectedItem}
										usedIn
									/>
								</ItemDetailSection>
							)}
						</AcquisitionState>
					</UsagePanel>
					{selectedTab === "prices" && (
						<ItemDetailPriceHistory
							itemId={selectedItemId}
							mode={gameMode}
							onAvailabilityChange={setHasLoadedPriceHistory}
						/>
					)}
					{selectedTab === "analytics" && (
						<ItemDetailMarketAnalytics itemId={selectedItemId} mode={gameMode} item={itemDetailsById[selectedItemId]} />
					)}
				</div>
			)}
		</section>
	);
}

const NO_EVALUATIONS: Readonly<Record<string, RecipeEvaluation>> = {};

function UsagePanel({ active, children }: { active: boolean; children: ReactNode }) {
	return active ? <div className="contents">{children}</div> : null;
}

function AcquisitionState({
	loading,
	error,
	warning,
	empty,
	children,
	onRetry,
}: {
	loading: boolean;
	error: string | null;
	warning: string | null;
	empty: boolean;
	children: ReactNode;
	onRetry: () => void;
}) {
	if (loading) {
		return <p className="px-4 py-6 text-sm text-muted-foreground">Loading acquisition data…</p>;
	}
	if (error) {
		return <ErrorState message={error} onRetry={onRetry} />;
	}
	if (empty) {
		return (
			<div>
				{warning && <p className="px-4 pt-4 text-sm text-warning">{warning}</p>}
				<p className="px-4 py-6 text-sm text-muted-foreground">No matching records.</p>
			</div>
		);
	}
	return (
		<div className="space-y-4">
			{warning && <p className="border-b border-border-color px-4 py-2 text-xs text-warning">{warning}</p>}
			{children}
		</div>
	);
}

function RelationState({
	loading,
	error,
	loadingMessage,
	onRetry,
}: {
	loading: boolean;
	error: string | null;
	loadingMessage: string;
	onRetry: () => void;
}) {
	if (error) return <ErrorState message={error} onRetry={onRetry} compact />;
	return (
		<p className={`border-b border-border-color px-4 py-2 text-xs ${"text-muted-foreground"}`}>
			{loading ? loadingMessage : null}
		</p>
	);
}

function ErrorState({
	message,
	onRetry,
	compact = false,
}: {
	message: string;
	onRetry: () => void;
	compact?: boolean;
}) {
	const actionLabel = message.startsWith("The data release changed") ? "Refresh page" : "Try again";
	return (
		<div
			className={`flex items-center justify-between gap-3 text-warning ${compact ? "border-b border-border-color px-4 py-2 text-xs" : "px-4 py-6 text-sm"}`}
		>
			<span className="min-w-0 wrap-anywhere">{message}</span>
			<button
				type="button"
				onClick={onRetry}
				className="shrink-0 rounded border border-warning/30 px-2 py-1 text-xs hover:bg-warning/10"
			>
				{actionLabel}
			</button>
		</div>
	);
}

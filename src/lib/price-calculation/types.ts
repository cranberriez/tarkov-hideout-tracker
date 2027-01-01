import type { BarterRecord, CraftRecord, RecipeInputAttributes } from "@/types/recipes";
import type { ItemSummary, TraderPurchaseOffer } from "@/types/items";

export interface ManualPriceOverride {
	buy?: number;
	sell?: number;
	/** Gross empty-container sale price; calculation consumers deduct flea tax. */
	emptyValue?: number;
	/** Older overrides infer flea when accessible, otherwise a trader sale. */
	sellSource?: "flea" | "trader";
}

export type ManualPriceOverrides = Record<string, ManualPriceOverride>;

export type AcquisitionMethod = "flea" | "trader" | "barter" | "craft" | "sell" | "empty" | "unavailable";

export interface AcquisitionAlternative {
	method: Exclude<AcquisitionMethod, "unavailable">;
	sourceId?: string;
	traderOffer?: TraderPurchaseOffer;
	batches: number;
	totalCost: number;
	theoreticalCost: number;
	durationSeconds: number;
	children: AcquisitionPlan[];
}

export interface LockReason {
	kind: "flea" | "quest" | "vendor" | "station" | "unavailable";
	message: string;
	questId?: string;
	/** Station or trader ID for station/vendor locks. */
	sourceId?: string;
	/** Level that removes the lock: player level (flea), loyalty (vendor) or station level. */
	requiredLevel?: number;
}

export interface LockedAcquisitionAlternative {
	/** Display-only price; never makes a locked route eligible. */
	estimatedUnitPrice?: number;
	method: Exclude<AcquisitionMethod, "unavailable">;
	sourceId?: string;
	traderOffer?: TraderPurchaseOffer;
	lockReasons: LockReason[];
	/** Present when the locked route can be priced for manual inspection. */
	batches?: number;
	durationSeconds?: number;
	children?: AcquisitionPlan[];
}

export interface AcquisitionPlan extends RecipeInputAttributes {
	lockedAlternatives?: LockedAcquisitionAlternative[];
	lockReasons?: LockReason[];
	itemId: string;
	quantity: number;
	method: AcquisitionMethod;
	sourceId?: string;
	traderOffer?: TraderPurchaseOffer;
	batches: number;
	totalCost: number | null;
	selectedRouteTheoreticalCost?: number;
	theoreticalCost: number | null;
	theoreticalMethod: AcquisitionMethod;
	directBuyCost: number | null;
	directBuyMethod: "flea" | "trader" | null;
	durationSeconds: number;
	children: AcquisitionPlan[];
	alternatives: AcquisitionAlternative[];
}

export interface RecipeEvaluation {
	lockReasons: LockReason[];
	outputLockReasons: LockReason[];
	/** The selected sale value uses an unstable flea estimate. */
	sellValueIsEstimate?: boolean;
	sellSourceLabel?: string;
	id: string;
	kind: "barter" | "craft";
	outputItemId: string;
	outputCount: number;
	requiredItems: AcquisitionPlan[];
	cost: number | null;
	theoreticalCost: number | null;
	sellValue: number | null;
	/** Gross asking value; sellValue is the proceeds after the listing fee. */
	grossSellValue?: number | null;
	sellFee?: number | null;
	profit: number | null;
	inputSellValue: number | null;
	profitVsSellingInputs: number | null;
	durationSeconds: number;
	profitPerHour: number | null;
	directBuyCost: number | null;
	directBuyMethod: "flea" | "trader" | null;
	isPracticallyWorthwhile: boolean | null;
	barter?: BarterRecord;
	/** Evaluation copy with skill-adjusted duration; source records remain unchanged. */
	craft?: CraftRecord;
}

export interface PriceCalculationContext {
	itemsById: Readonly<Record<string, ItemSummary>>;
	bartersByItemId: Readonly<Record<string, BarterRecord[]>>;
	craftsByItemId: Readonly<Record<string, CraftRecord[]>>;
	overrides?: ManualPriceOverrides;
	craftingSkillLevel?: number;
	hideoutManagementSkillLevel?: number;
	playerLevel?: number;
	/** Omission preserves station-agnostic calculations. Missing entries mean level zero. */
	stationLevels?: Readonly<Record<string, number>>;
	/** Defaults to true; applies to outputs, never input opportunity values. */
	useTraderSaleForLockedOutputs?: boolean;
	valueOwnedInputs?: boolean;
	maxDepth?: number;
	allowBarters?: boolean;
	allowCrafts?: boolean;
	allowTraderPurchases?: boolean;
	traderLoyaltyLevels?: Readonly<Record<string, number>>;
	completedQuests?: Readonly<Record<string, boolean>>;
}

export interface RecipeCalculatorInput {
	itemsById: Readonly<Record<string, ItemSummary>>;
	barters: readonly BarterRecord[];
	crafts: readonly CraftRecord[];
	overrides?: ManualPriceOverrides;
	craftingSkillLevel?: number;
	hideoutManagementSkillLevel?: number;
	playerLevel?: number;
	/** Omission preserves station-agnostic calculations. Missing entries mean level zero. */
	stationLevels?: Readonly<Record<string, number>>;
	/** Defaults to true; applies to outputs, never input opportunity values. */
	useTraderSaleForLockedOutputs?: boolean;
	valueOwnedInputs?: boolean;
	maxDepth?: number;
	allowBarters?: boolean;
	allowCrafts?: boolean;
	allowTraderPurchases?: boolean;
	traderLoyaltyLevels?: Readonly<Record<string, number>>;
	completedQuests?: Readonly<Record<string, boolean>>;
}

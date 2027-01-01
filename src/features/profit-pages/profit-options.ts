import { normalizeCraftingSkillLevel } from "../../lib/price-calculation/crafting-skill";
import { normalizeHideoutManagementSkillLevel } from "../../lib/price-calculation/craft-rules";
import type { GameMode } from "@/lib/game-mode";

export interface ProfitOptions {
	craftingSkillLevel: number;
	hideoutManagementSkillLevel: number;
	includeRef: boolean;
	valueOwnedInputs: boolean | null;
	availableOnly: boolean;
	profitableOnly: boolean;
	showTopOnly: boolean;
	topCount: number;
	ignorePlayerLevel: boolean;
	useTraderSaleForLockedOutputs: boolean;
	preferBestLockedRoute: boolean;
	allowCrafts: boolean;
	allowBarters: boolean;
	lockFilters: {
		flea: boolean;
		quest: boolean;
		vendor: boolean;
		station: boolean;
	};
}

export const DEFAULT_PROFIT_OPTIONS: ProfitOptions = {
	craftingSkillLevel: 0,
	hideoutManagementSkillLevel: 0,
	includeRef: false,
	valueOwnedInputs: null,
	availableOnly: false,
	profitableOnly: false,
	showTopOnly: false,
	topCount: 2,
	ignorePlayerLevel: false,
	useTraderSaleForLockedOutputs: true,
	preferBestLockedRoute: false,
	allowCrafts: true,
	allowBarters: true,
	lockFilters: {
		flea: false,
		quest: false,
		vendor: false,
		station: false,
	},
};

function record(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function parseProfitOptions(raw: string | null): ProfitOptions {
	let value: Record<string, unknown> = {};
	try {
		value = record(JSON.parse(raw ?? "null"));
	} catch {
		// Invalid saved options fall back to the existing defaults.
	}
	const options = {
		...DEFAULT_PROFIT_OPTIONS,
		lockFilters: { ...DEFAULT_PROFIT_OPTIONS.lockFilters },
	};
	for (const key of [
		"includeRef",
		"valueOwnedInputs",
		"availableOnly",
		"profitableOnly",
		"showTopOnly",
		"ignorePlayerLevel",
		"useTraderSaleForLockedOutputs",
		"preferBestLockedRoute",
		"allowCrafts",
		"allowBarters",
	] as const) {
		if (typeof value[key] === "boolean") options[key] = value[key];
	}
	options.craftingSkillLevel = normalizeCraftingSkillLevel(value.craftingSkillLevel);
	if (
		typeof value.topCount === "number" &&
		Number.isInteger(value.topCount) &&
		value.topCount >= 1 &&
		value.topCount <= 5
	)
		options.topCount = value.topCount;
	options.hideoutManagementSkillLevel = normalizeHideoutManagementSkillLevel(value.hideoutManagementSkillLevel);
	const filters = record(value.lockFilters);
	for (const key of ["flea", "quest", "vendor", "station"] as const) {
		if (typeof filters[key] === "boolean") options.lockFilters[key] = filters[key];
	}
	return options;
}

export function profitOptionsStorageKey(mode: GameMode | `KORD:${string}`): string {
	return `tarkov-profit-options-v1:${mode}`;
}

export function createProfitOptionsStore(
	mode: GameMode | `KORD:${string}`,
	getStorage: () => Pick<Storage, "getItem" | "setItem">,
) {
	const key = profitOptionsStorageKey(mode);
	let snapshot = DEFAULT_PROFIT_OPTIONS;
	let lastRaw: string | null | undefined;

	function getSnapshot(): ProfitOptions {
		try {
			const stored = getStorage().getItem(key);
			const legacy =
				stored === null && mode.startsWith("KORD:") ? getStorage().getItem(profitOptionsStorageKey("KORD")) : null;
			// Display preferences remain familiar; character skills start fresh.
			const raw =
				stored ??
				(legacy
					? JSON.stringify({ ...parseProfitOptions(legacy), craftingSkillLevel: 0, hideoutManagementSkillLevel: 0 })
					: null);
			if (raw !== lastRaw) {
				snapshot = parseProfitOptions(raw);
				lastRaw = raw;
			}
		} catch {
			// Keep session options usable when browser storage is unavailable.
		}
		return snapshot;
	}

	function setOption<K extends keyof ProfitOptions>(keyName: K, value: ProfitOptions[K]) {
		snapshot = { ...getSnapshot(), [keyName]: value };
		try {
			const raw = JSON.stringify(snapshot);
			getStorage().setItem(key, raw);
			lastRaw = raw;
		} catch {
			// Retain the edited snapshot for this visit if storage rejects the write.
		}
	}

	return { getSnapshot, setOption };
}

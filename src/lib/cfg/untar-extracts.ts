import { GAME_MODE_CONFIG, type GameMode } from "../game-mode";
import type { SeasonId } from "./seasons";
import type { MapExplorerMapKey } from "./map-explorer";

/**
 * PMC supplement for UNTAR Control. IDs and names checked 2027-01-02 against
 * https://json.tarkov.dev/pvp-season/maps and /pvp-season/maps_en.
 * Keep payments, switches, co-op and flare markers in the base map data.
 * Carry requirements do not imply consumption.
 *
 * Individual conditions are community observations, not live availability.
 * https://tarkovwiki.com/season/extracts
 * https://timesaver.gg/blog/tarkov-season-2-extracts
 * https://outputlag.com/guides/tarkov-season-2-extracts-gps/
 * Corroborated = multiple guides agree. Reported = tentative or single source.
 * Disputed = conflicting skill levels reported.
 */
type Evidence = "corroborated" | "reported" | "disputed";
type Skill = "Endurance" | "Intellect" | "Strength" | "Perception";
export type UntarCondition = { readonly evidence: Evidence } & (
	| { readonly kind: "skill"; readonly skill: Skill; readonly level: number }
	| { readonly kind: "carry"; readonly itemId: string }
	| {
			readonly kind: "delayed";
			/** Approximate minutes elapsed since raid start. Omitted when unknown. */ readonly afterMinutes?: number;
	  }
	| { readonly kind: "solo" | "noBackpack" | "noBodyArmor" | "notHostileToUntar" | "closeDoor" | "boatPresent" }
);
export interface UntarExtract {
	readonly map: MapExplorerMapKey;
	/** Review label only. Never join by translated name. */
	readonly name: string;
	readonly conditions: readonly UntarCondition[];
}
const carry = (itemId: string, evidence: Evidence = "corroborated"): UntarCondition => ({
	kind: "carry",
	itemId,
	evidence,
});
const skill = (skill: Skill, level: number, evidence: Evidence = "corroborated"): UntarCondition => ({
	kind: "skill",
	skill,
	level,
	evidence,
});
const opensAfter = (afterMinutes: number, evidence: Evidence = "corroborated"): UntarCondition => ({
	kind: "delayed",
	afterMinutes,
	evidence,
});
const delayed: UntarCondition = { kind: "delayed", evidence: "corroborated" };
const reportedDelay: UntarCondition = { kind: "delayed", evidence: "reported" };
const neutral: UntarCondition = { kind: "notHostileToUntar", evidence: "corroborated" };
const solo: UntarCondition = { kind: "solo", evidence: "corroborated" };
const reportedSolo: UntarCondition = { kind: "solo", evidence: "reported" };
const noBackpack: UntarCondition = { kind: "noBackpack", evidence: "corroborated" };
const reportedNoBackpack: UntarCondition = { kind: "noBackpack", evidence: "reported" };
const closeDoor: UntarCondition = { kind: "closeDoor", evidence: "reported" };
const boatPresent: UntarCondition = { kind: "boatPresent", evidence: "reported" };
const gps = carry("6b0c1d4a64f2b83e5e03d3f8");
const climbing: readonly UntarCondition[] = [
	carry("5c0126f40db834002a125382"), // Red Rebel
	carry("5c12688486f77426843c7d32"), // Paracord
	{ kind: "noBodyArmor", evidence: "corroborated" },
];

// Ground Zero 21+ has distinct IDs. Its requirements are inferred from the base map.
function asReported(condition: UntarCondition): UntarCondition {
	return condition.evidence === "corroborated" ? { ...condition, evidence: "reported" } : condition;
}

const byId: Readonly<Record<string, UntarExtract>> = {
	f367bab752ed8474989104613d1151e9434f2bd4: {
		map: "customs",
		name: "Railroad to Reserve",
		conditions: [opensAfter(10), solo],
	},
	ab12c1f902a669fb0c940820e8cc40d7131e3208: { map: "customs", name: "UN Checkpoint", conditions: [neutral] },
	"3f7e27d7bae8ffb6e3004af071b18bf0e7d896b8": {
		map: "customs",
		name: "ZB-1013",
		conditions: [carry("6aa2f6565d82e97ee9076820", "reported")],
	},
	"59c2c12e375a1b45a8e5ac1a32c5581b593aa4df": {
		map: "customs",
		name: "ZB-1011",
		conditions: [opensAfter(10, "reported")],
	},
	f4cdf3dbe54ef647a2a798266a39f1761f871b96: { map: "customs", name: "Trailer Park", conditions: [gps] },
	"19695d05e08b49ce810d916a6047901797f2ae95": { map: "customs", name: "UN Dorms V-Ex", conditions: [neutral] },
	"66f71d2b38d7af05a0fa888343dda2d5df97b314": { map: "woods", name: "ZB-016", conditions: [delayed] },
	"4974ff5e776497fdc1c633bbf740768865606fef": {
		map: "woods",
		name: "Village Ford",
		conditions: [skill("Endurance", 7)],
	},
	"5e2529edb827c041cb4198afb28b8c1ded6eace9": { map: "woods", name: "Outskirts", conditions: [gps] },
	bd8c86edf705cfb2bd02f8ccc95e64ed3450760c: { map: "woods", name: "UN Roadblock South", conditions: [neutral] },
	"69c8400dbe1a154ddc5a4617d3ae2053239f4f33": { map: "woods", name: "RUAF Gate", conditions: [delayed, reportedSolo] },
	a146c5c24bd269c53efefdb65d3c588a616fe64d: { map: "woods", name: "Abandoned UN Post", conditions: [noBackpack] },
	"7fc08de080485172b8367d4c8b890c20b1659666": { map: "woods", name: "UN Bridge V-Ex", conditions: [neutral] },
	"7bdf4ff52b59f4bb8d60cc0ec90a932596b0f6ac": {
		map: "interchange",
		name: "Saferoom Exfil",
		conditions: [carry("5e42c81886f7742a01529f57"), closeDoor],
	},
	"714a00d27d6ac36ca35a714c54b5517b32373914": {
		map: "interchange",
		name: "Railway Exfil",
		conditions: [opensAfter(15)],
	},
	"56bd754c4ce1864b212e908114bd6190940e01c2": { map: "interchange", name: "UN Checkpoint", conditions: [neutral] },
	"0db6fea7c6f1d1cb9c0a442526b0cdb6a3f88fee": {
		map: "interchange",
		name: "Exit to Railway",
		conditions: [skill("Strength", 7)],
	},
	a4eda5696382702ab6c5eab2a5206755a46480af: {
		map: "interchange",
		name: "Roadside Pipeline",
		conditions: [noBackpack, skill("Strength", 7), solo],
	},
	d776dbf5f7e476e705b95bdc94c7d5710655da8c: {
		map: "interchange",
		name: "UN Power Station V-Ex",
		conditions: [neutral],
	},
	"58b21021d80db728cd7db688a00677980593bf85": {
		map: "ground-zero",
		name: "Nakatani Basement Stairs",
		conditions: [skill("Endurance", 5, "disputed")],
	},
	af20846a32f03fec90986c60eb732da7b87f72b0: {
		map: "ground-zero",
		name: "Emercom Checkpoint",
		conditions: [opensAfter(15, "reported")],
	},
	"40aeee342f64621cc8f5f2cc68074aa45b46182f": {
		map: "ground-zero",
		name: "Meat Truck Hatch",
		conditions: [noBackpack, reportedSolo],
	},
	b12fdc2e9b47d318ef18343cc16e8321e49cc1b9: {
		map: "ground-zero",
		name: "UN Police Cordon V-Ex",
		conditions: [neutral],
	},
	f7da3681df4ae3bd7b3d5ba0e0f960dc1722d23f: { map: "shoreline", name: "Climber's Trail", conditions: [...climbing] },
	cf857a4cc48ed3c8c6dd27f7d55d6348ffbdbc68: { map: "shoreline", name: "Tunnel", conditions: [skill("Intellect", 7)] },
	ef41c42e56e8f67e5835245dd4f66c4ed8684db9: { map: "shoreline", name: "Path to Lighthouse", conditions: [gps] },
	a302bfd6b8b040202ce873db7386f930318c3f0b: { map: "shoreline", name: "UN Checkpoint", conditions: [neutral] },
	"04d0f85f6abb2d77d803449be6918c26efc58478": {
		map: "shoreline",
		name: "Railway Bridge",
		conditions: [opensAfter(10, "reported"), reportedSolo],
	},
	aef6de6ce5e7c898a2a6a65c4433e683f4e06baa: {
		map: "shoreline",
		name: "Pier Boat",
		conditions: [boatPresent, reportedDelay],
	},
	"0809aa45bd1427d17f35877d6d28355e0c4b4245": {
		map: "shoreline",
		name: "UN Road to North V-Ex",
		conditions: [neutral],
	},
	"73ce3c0b6f2e55c2d5d38132e4046244cb7ddcfa": { map: "lighthouse", name: "Southern Road", conditions: [delayed] },
	a2f8464f5b47a91fbc0ecf12e1183a8c4884d9b0: { map: "lighthouse", name: "Mountain Pass", conditions: [...climbing] },
	"7abf70359636bf5dc3515359a3553cb0731d4f4e": { map: "lighthouse", name: "UN Checkpoint North", conditions: [neutral] },
	"014665d5e412c7e8b6d22a6a6f913488f25aba9a": {
		map: "lighthouse",
		name: "Passage to Shoreline",
		conditions: [reportedNoBackpack],
	},
	ea246eff1c13f20a0cfc520e7a664e4439ba70a9: {
		map: "lighthouse",
		name: "UN Road to Reserve V-Ex",
		conditions: [neutral],
	},
	"51cfcc623bcf29fa75c44fe4997e4b130ffbba34": {
		map: "streets-of-tarkov",
		name: "Collapsed Crane",
		conditions: [skill("Perception", 15, "disputed")],
	},
	"62268c2eccf21f2a38b8ad9c7a18fcdd470b6ff3": { map: "streets-of-tarkov", name: "Crash Site", conditions: [delayed] },
	faaa78ad8ea79ae073fc497da44fedc3cc0364be: { map: "streets-of-tarkov", name: "Damaged House", conditions: [delayed] },
	"321358e7c712157a0692f8212c0ce644a85d8d9a": {
		map: "streets-of-tarkov",
		name: "Stylobate Building Elevator",
		conditions: [delayed],
	},
	d6ad5db0e5a244dbf1bd876325a357d1030fe6b1: {
		map: "streets-of-tarkov",
		name: "Sewer River",
		conditions: [reportedNoBackpack],
	},
	dd263ba81dc18be1d7e25f213b19481699c0a898: {
		map: "streets-of-tarkov",
		name: "UN Expo Checkpoint",
		conditions: [neutral],
	},
	f71570c07f1f8b40a2faafda5c07dd6a74845b94: {
		map: "streets-of-tarkov",
		name: "UN Primorsky V-Ex",
		conditions: [neutral],
	},
	"5387acd72c276344eeda02f776243dd2ccc504cd": {
		map: "ground-zero-21",
		name: "Nakatani Basement Stairs",
		conditions: [skill("Endurance", 5, "disputed")].map(asReported),
	},
	d892aecdc698d774791207d2819549cb882eca67: {
		map: "ground-zero-21",
		name: "Emercom Checkpoint",
		conditions: [opensAfter(15, "reported")].map(asReported),
	},
	"7856799740fee02f232129249d0c7da814bf9c9c": {
		map: "ground-zero-21",
		name: "Meat Truck Hatch",
		conditions: [noBackpack, reportedSolo].map(asReported),
	},
	"7445517358da6ab51541e8e8d5793afb100d79b6": {
		map: "ground-zero-21",
		name: "UN Police Cordon V-Ex",
		conditions: [neutral].map(asReported),
	},
};

/** Some Woods PMC and Scav exits share IDs. Pass the player's side, not the marker faction.
 * Missing coverage means unknown, never an unconditional exit. */
export function getUntarExtract(
	mode: GameMode,
	season: SeasonId | null,
	side: "pmc" | "scav",
	map: string,
	extractId: string,
): UntarExtract | undefined {
	if (!GAME_MODE_CONFIG[mode].seasonal || season !== "season-2" || side !== "pmc") return;
	const rule = byId[extractId];
	return rule?.map === map ? rule : undefined;
}

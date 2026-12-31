import type { QuestWorkspaceQuest } from "@/types/quests";

// Reference data only. No invented provider IDs, objectives, rewards or player-state keys.
export interface ReferenceStep {
	name: string;
	location?: string;
	description?: string;
	stage?: string;
	previousId?: string;
	objectives?: string[];
}

export interface ReferenceLine {
	title: string;
	source: string;
	steps: ReferenceStep[];
}

// https://tarkov.aquapado.com/guide/en/season/quests/ has early objectives.
// The remaining names are listed at https://tarkov-changes.com/season.
const untar: ReferenceLine = {
	title: "UNTAR Control",
	source: "https://tarkov-changes.com/season",
	steps: [
		{
			name: "Peace Begins with Me",
			location: "Peacekeeper",
			description: "Kill five Scavs without engaging UNTAR personnel.",
		},
		{
			name: "Lay the Cable",
			location: "Peacekeeper · Interchange and Customs",
			description: "Leave electronic or power supplies at two sites on each map. Avoid firing on UNTAR.",
		},
		{
			name: "Rerouting...",
			location: "Peacekeeper · Woods",
			description: "Look near the northern Scav bunker for the mobile unit’s reports and return them to Peacekeeper.",
		},
		{ name: "Decapitate the Hydra", location: "Peacekeeper", description: "Defeat three bosses." },
		...[
			"Full Disclosure",
			"Vanguard",
			"Radio Silence",
			"Roll Call",
			"Battlefield Grapevine - Part 1",
			"Battlefield Grapevine - Part 2",
			"Crisis of Confidence",
			"Counterattack",
			"Winter Fishing",
			"Field Tribunal",
			"Damage Control",
		].map((name) => ({ name })),
		{ name: "Reshaping the Market", location: "Peacekeeper · Side task", description: "Deliver full fuel tanks." },
		{
			name: "In and Out",
			location: "Skier · Side task · Reserve",
			description: "Stash a key from each PSP and PSV pair at the warehouses, then leave via the Woods exit.",
		},
	],
};

// Archived character reference. The two laptop outcomes are alternatives.
// https://lfcarry.com/guides/tarkov-kord-breach-quests
const kord: ReferenceLine = {
	title: "KORD Breach",
	source: "https://timesaver.gg/blog/tarkov-kord-breach-seasonal-rewards-guide",
	steps: [
		{ name: "Uninvited Guests - Part 1", location: "Prapor" },
		{ name: "Uninvited Guests - Part 2", location: "BTR Driver" },
		{ name: "Cast the Net", location: "Prapor" },
		{ name: "Know Your Enemy", location: "Prapor" },
		{ name: "Reverse Gear", location: "Prapor" },
		{ name: "Key to Understanding", location: "Fence" },
		{ name: "What's in the Bag?", location: "Fence" },
		{ name: "Forbidden Knowledge", location: "Fence" },
		{ name: "Sheep in Wolf’s Clothing", location: "Fence" },
		{ name: "Final Stretch", stage: "10A", location: "Fence · Laptop choice" },
		{ name: "Consequences of Our Decisions", stage: "10B", location: "Mechanic · Laptop choice" },
		{ name: "Desperate Assault", location: "Mechanic" },
		{ name: "Break the Chain", location: "Mechanic" },
		{ name: "Digital Puzzle", location: "Mechanic" },
		{ name: "Price for Information", location: "Lightkeeper" },
		{ name: "In the Name of Humanity...", location: "Lightkeeper" },
		{ name: "...for the Good of the Chosen", location: "Lightkeeper" },
		{ name: "Historical Prospects", location: "Lightkeeper" },
	],
};

const wiki = "https://escapefromtarkov.fandom.com/wiki/";
const guidingHand: ReferenceLine = {
	title: "The Guiding Hand · Jaeger",
	source: wiki + "The_Guiding_Hand_-_Failed_Retreat",
	steps: [
		{
			name: "Failed Retreat",
			stage: "01",
			location: "Reserve",
			description: "Investigate the Woods transit and both guard barracks.",
			objectives: ["Inspect the Woods transit.", "Check the first guard barracks.", "Check the second guard barracks."],
		},
		{
			name: "Trails",
			stage: "02",
			location: "Lighthouse · Woods · Customs",
			description: "Read the notes left near the three transits.",
		},
		{
			name: "In Beast's Skin",
			stage: "03",
			description:
				"Complete the three trials below in any order, then turn this in to Jaeger to unlock both Woods transits.",
		},
		{
			name: "The Mark",
			previousId: "custom-guiding-hand-the-mark",
			stage: "3A",
			location: "Lighthouse · Reserve · Shoreline",
			description: "Stash a Killer's knife on each map.",
		},
		{
			name: "Blind Ones",
			stage: "3B",
			location: "Woods · Lighthouse · Reserve",
			description: "Eliminate two PMCs without dying.",
		},
		{
			name: "Master of The Dark",
			stage: "3C",
			location: "Woods · Interchange · Lighthouse · Customs",
			description: "Eliminate three targets per map between 22:00 and 06:00.",
			objectives: [
				"Woods · 3 eliminations",
				"Interchange · 3 eliminations",
				"Lighthouse · 3 eliminations",
				"Customs · 3 eliminations",
			],
		},
		{
			name: "Invitation",
			stage: "04",
			location: "Woods · End of the Line",
			description:
				"After all three trials, use either Woods transit. Completing Invitation unlocks direct map selection.",
			objectives: [
				"Enter End of the Line through the Woods bunker or mountain transit.",
				"Follow the symbols in the railway hall to Boris.",
				"Collect and listen to Boris’s final recording.",
				"Search the control room filing cabinet and desk for the Rostekhnadzor report.",
				"Recover the internal TerraGroup data from the same room.",
				"Hand the report to Jaeger.",
				"Hand the TerraGroup data to Jaeger.",
				"Optional · Inspect the holding area.",
				"Optional · Inspect the torture room.",
				"Optional · Retrieve the tunnel map for bunker access.",
			],
		},
	],
};

// Regular PvP and PvE use different hand-in counts from the seasonal character.
const christmas: ReferenceLine = {
	title: "Christmas 2026",
	source: "https://escapefromtarkov.fandom.com/wiki/Events#Christmas_Event_2026_(26_December_2026)",
	steps: [
		{
			name: "Christmas Dinner",
			location: "Prapor",
			description:
				"Find in raid and hand over five each of sausage, peas and mayo, three jars of pickles, one vodka and one whiskey.",
		},
		{ name: "Cheer Up", location: "Prapor", description: "Build the level 1 Christmas Tree in the Hideout." },
		{
			name: "Holiday Beyond the Means",
			location: "Skier",
			description: "Eliminate 10 PMCs wearing a Santa or Ded Moroz hat and beard.",
		},
		{
			name: "Illegal Logging",
			location: "Jaeger",
			description:
				"Between 22:00 and 10:00, kill five Scavs in forest areas on each of Woods, Shoreline, Lighthouse and Customs.",
		},
	],
};

const seasonalChristmas: ReferenceLine = {
	...christmas,
	steps: christmas.steps.map(({ name, location }) => ({ name, location })),
};

export function stepSource(line: ReferenceLine, step: ReferenceStep) {
	if (line === guidingHand) return wiki + "The_Guiding_Hand_-_" + step.name.replaceAll(" ", "_");
	if (line === christmas || line === seasonalChristmas) return wiki + step.name.replaceAll(" ", "_") + "_(2026)";
	return null;
}

export function referenceLine(key: string, seasonal = true) {
	if (key === "winter") return seasonal ? seasonalChristmas : christmas;
	if (key === "season-1") return kord;
	if (key === "season-2") return untar;
	if (key === "end-of-the-line") return guidingHand;
	return null;
}

function slug(name: string) {
	return name
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

// Name matches decide placement only. A guide check can never complete a catalog quest.
export function orderedSteps(line: ReferenceLine, quests: QuestWorkspaceQuest[]) {
	const remaining = new Set(quests);
	const steps = line.steps.map((step, index) => {
		const key = slug(step.name);
		const quest = [...remaining].find((q) =>
			[q.normalizedName, q.name].some(
				(name) =>
					name && slug(name).replace(/^(?:season-\d+-)?(untar-control|kord-breach|the-guiding-hand)-/, "") === key,
			),
		);
		if (quest) remaining.delete(quest);
		const ordinal = line === kord && index > 10 ? index : index + 1;
		const number = step.stage ?? (step.location?.includes("Side task") ? "Side" : String(ordinal).padStart(2, "0"));
		return { step, key, quest, number };
	});
	return { steps, extra: [...remaining] };
}

export function missingReferenceSteps(line: ReferenceLine, quests: QuestWorkspaceQuest[]) {
	return orderedSteps(line, quests)
		.steps.filter((row) => !row.quest)
		.map((row) => row.step);
}

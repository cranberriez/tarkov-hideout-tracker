import type { QuestWorkspaceQuest } from "@/types/quests";

// Reference data only. No invented provider IDs, objectives, rewards or player-state keys.
export interface ReferenceStep {
	name: string;
	location?: string;
	description?: string;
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
		{ name: "Final Stretch", location: "Fence · Laptop choice" },
		{ name: "Consequences of Our Decisions", location: "Mechanic · Laptop choice" },
		{ name: "Desperate Assault", location: "Mechanic" },
		{ name: "Break the Chain", location: "Mechanic" },
		{ name: "Digital Puzzle", location: "Mechanic" },
		{ name: "Price for Information", location: "Lightkeeper" },
		{ name: "In the Name of Humanity...", location: "Lightkeeper" },
		{ name: "...for the Good of the Chosen", location: "Lightkeeper" },
		{ name: "Historical Prospects", location: "Lightkeeper" },
	],
};

const guidingHand: ReferenceLine = {
	title: "The Guiding Hand · Jaeger",
	source: "https://overgear.com/guides/eft/the-guiding-hand-quest-walkthrough/",
	steps: [
		{
			name: "Trails",
			location: "Lighthouse · Woods · Customs",
			description: "Read the notes left near the three transit points.",
		},
		{
			name: "Failed Retreat",
			location: "Reserve",
			description: "Investigate the transit to Woods and both guard barracks.",
		},
		{ name: "In Beast’s Skin", description: "Complete The Mark, Blind Ones and Master of the Dark in any order." },
		{
			name: "The Mark",
			location: "Lighthouse · Reserve · Shoreline",
			description: "Leave a Killer’s Knife at the designated spot on each map.",
		},
		{
			name: "Blind Ones",
			location: "Woods · Lighthouse · Reserve",
			description: "Eliminate two PMCs and stay alive through the trial.",
		},
		{
			name: "Master of the Dark",
			location: "Woods · Interchange · Lighthouse · Customs",
			description: "Get three nighttime eliminations on each of the four maps.",
		},
		{
			name: "Invitation",
			location: "Woods · End of the Line",
			description: "Take the bunker transit from Woods. Search the railway hall for two documents and Boris’s message.",
		},
		{
			name: "Price of Scientific Discovery",
			location: "End of the Line",
			description: "Investigate three rooms in the laboratory, eliminate five Followers and deliver the note.",
		},
		{
			name: "Last Trump Card",
			location: "End of the Line",
			description: "Locate the entrance hall on the approach to the reactor.",
		},
	],
};

export function referenceLine(key: string) {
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

// A partial catalog replaces only matching steps. Slugs reconcile display rows, never progress.
export function missingReferenceSteps(line: ReferenceLine, quests: QuestWorkspaceQuest[]) {
	const published = new Set(
		quests.flatMap((q) =>
			[q.normalizedName, q.name]
				.filter(Boolean)
				.map((name) => slug(name).replace(/^(?:season-\d+-)?(untar-control|kord-breach|the-guiding-hand)-/, "")),
		),
	);
	return line.steps.filter((step) => !published.has(slug(step.name)));
}

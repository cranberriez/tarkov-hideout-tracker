import { formatPoints } from "@/features/seasons/modifiers/types";

// Keep the release snapshot independent of later balance patches and Season 1 comparisons.
const points = [
	["Cold-Blooded", -4, -2],
	["Peacekeeper's Insurance", -4, -3],
	["Prodigy", -4, -3],
	["Deadline", 4, 3],
	["Exhaustion", 5, 4],
	["Extrovert", 3, 1],
	["Personality Vacuum", 6, 5],
] as const;

const effects = [
	["Juice Time", "Only Russian Army Pineapple Juice grants the 240-second Painkiller effect."],
	["Safecracker", "The chance to preserve key or keycard durability fell from 50% to 40%."],
	[
		"Ref's Builders",
		"You can only build Hideout modules with GP coins and Lega Medals. The Stash keeps its standard requirements.",
	],
	["Street Tax", "The weekly Scav payment is now described as a large amount of protection money."],
	["Introvert", "The 30% skill progression bonus applies when playing solo in raids."],
	["Extrovert", "The 30% skill progression penalty applies when playing solo in raids."],
];

const added = [
	[
		"Zero to Hero",
		"Average, Hercules, Fast Crafting, Street Tax, The Tarkov Shooter, Kleptomaniac and “Tap, Rack, Roll”",
	],
	["Personality Vacuum", "Heavyweight and Sprinter"],
	["Heavyweight", "Third Leg"],
	["Extrovert", "Prodigy and Incompetent"],
	["Introvert", "Prodigy"],
	["Fast Crafting", "Advanced Hideout and Ref's Builders"],
	["Kappa Protocol", "Enhanced Secure Container"],
	["Dr. Jekyll", "Thrombophilia"],
	["No Love From Fence", "No Scav Runs and Street Tax"],
	["Exhaustion", "Marathon Runner"],
];

const allowed = [
	["Broken Secure Container", "Enhanced Secure Container"],
	["Kleptomaniac", "Three-Fingered and Shaky Aim"],
	["Shaky Aim", "The Tarkov Shooter"],
];

const confirmed = [
	[
		"Average",
		"Prodigy, Hercules, The Tarkov Shooter, Incompetent, Fast Crafting, Kleptomaniac, Introvert, Extrovert and “Tap, Rack, Roll”",
	],
	["Incompetent", "Prodigy and Introvert"],
	["Polyphagia", "Youth and Chronic Fatigue Syndrome"],
	["Youth", "Chronic Fatigue Syndrome and Exhaustion"],
	["Sprinter", "Third Leg, Marathon Runner and Heavyweight"],
	["Third Leg", "Personality Vacuum"],
	["Lucky", "Unlucky"],
	["Thrombophilia", "Hemophilia and Coagulopathy"],
	["Polydipsia", "Hypodipsia"],
	["Osteoporosis", "Sturdy Bones"],
	["Introvert", "Extrovert"],
	["Ref's Builders", "Advanced Hideout"],
	["Zero to Hero", "Kappa Protocol and Enhanced Secure Container"],
];

function ChangeList({ title, rows }: { title: string; rows: string[][] }) {
	return (
		<details className="rounded-lg bg-background">
			<summary className="cursor-pointer px-4 py-3 font-semibold hover:underline">{title}</summary>
			<dl className="space-y-3 px-4 pb-4">
				{rows.map(([name, text]) => (
					<div key={name} className="grid gap-1 sm:grid-cols-[12rem_1fr] sm:gap-4">
						<dt className="font-medium">{name}</dt>
						<dd className="text-muted-foreground">{text}</dd>
					</div>
				))}
			</dl>
		</details>
	);
}

export function SeasonTwoReleaseChanges() {
	return (
		<section
			id="release-changes"
			aria-labelledby="release-title"
			className="scroll-mt-24 space-y-4 rounded-lg bg-card p-4 text-sm sm:p-6"
		>
			<div className="space-y-1">
				<h2 id="release-title" className="text-xl font-bold">
					Season 2 release changes
				</h2>
				<p className="text-muted-foreground">
					These changes compare the UNTAR Control preview with the in-game modifiers at launch. If you planned a build
					before release, check its balance and incompatible picks.
				</p>
			</div>
			<div className="grid gap-6 lg:grid-cols-2">
				<table className="w-full self-start text-right tabular-nums">
					<caption className="pb-2 text-left font-semibold">Point changes</caption>
					<thead className="text-xs text-muted-foreground">
						<tr>
							<th className="text-left">Modifier</th>
							<th>Preview</th>
							<th>Release</th>
						</tr>
					</thead>
					<tbody>
						{points.map(([name, before, after]) => (
							<tr key={name} className="border-b border-border last:border-0">
								<th scope="row" className="py-2 text-left font-medium">
									{name}
								</th>
								<td className="text-muted-foreground">{formatPoints(before)}</td>
								<td className="font-bold">{formatPoints(after)}</td>
							</tr>
						))}
					</tbody>
				</table>
				<div className="space-y-2">
					<ChangeList title="6 effect and wording updates" rows={effects} />
					<p className="pt-2 text-muted-foreground">
						The builder now blocks 48 pairs. Read each row as separate pairs with the first modifier.
					</p>
					<ChangeList title="20 new incompatible pairs" rows={added} />
					<ChangeList title="4 pairs now allowed" rows={allowed} />
					<ChangeList title="28 predicted conflicts confirmed" rows={confirmed} />
				</div>
			</div>
		</section>
	);
}
